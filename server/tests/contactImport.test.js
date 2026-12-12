import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { Contact } from '../src/models/Contact.js';
import { Suppression } from '../src/models/Suppression.js';
import { hashEmail } from '../src/services/suppression.service.js';
import { User } from '../src/models/User.js';

const USER_ID = '507f1f77bcf86cd799439011';

const CSV = `Name,Email,Company,Job Title,Relationship,Notes,Phone
Asha Test,asha.test@example.com,Example Corp,Engineer,Alumni,"Same college, ECE",111
Ravi Test,RAVI.TEST@example.com,Example Corp,HR Manager,HR,,
Ravi Again,ravi.test@example.com,,,,,
Bad Email,not-an-email,,,,,
Meera Test,meera.test@example.com,,,Friend,,
Karan Test,karan.test@example.com,,,college senior,,
`;

let existing;
let onList;
let bulkWrite;

beforeEach(() => {
  const user = User.hydrate({ _id: USER_ID, name: 'Test', email: 't@example.com', tokenVersion: 0 });
  jest.spyOn(User, 'findById').mockResolvedValue(user);

  existing = [];
  onList = [];
  jest.spyOn(Suppression, 'find').mockImplementation(() => ({ select: async () => onList }));
  jest.spyOn(Contact, 'find').mockImplementation(() => ({ select: async () => existing }));
  bulkWrite = jest
    .spyOn(Contact, 'bulkWrite')
    .mockImplementation(async (operations) => ({ upsertedCount: operations.length }));
});

afterEach(() => jest.restoreAllMocks());

function upload(content, query = '') {
  const token = jwt.sign({ ver: 0 }, process.env.JWT_SECRET, { subject: USER_ID, expiresIn: 60 });
  return request(app)
    .post(`/api/contacts/import${query}`)
    .set('Cookie', `rf_session=${token}`)
    .set('X-ReachFlow-Client', 'test')
    .attach('file', Buffer.from(content), 'contacts.csv');
}

describe('CSV import', () => {
  it('previews by default and saves nothing', async () => {
    const { body } = await upload(CSV).expect(200);

    expect(body.data).toMatchObject({
      dryRun: true,
      totalRows: 6,
      readyCount: 3,
      importedCount: 0,
      ignoredColumns: ['Phone'],
    });
    expect(body.data.invalid.map((item) => item.row)).toEqual([5, 6]);
    expect(body.data.duplicates.map((item) => item.row)).toEqual([4]);
    expect(bulkWrite).not.toHaveBeenCalled();
  });

  it('imports only the good rows, for the logged-in user', async () => {
    const { body } = await upload(CSV, '?dryRun=false').expect(200);
    const operations = bulkWrite.mock.calls[0][0];

    expect(body.data.importedCount).toBe(3);
    expect(operations[0].updateOne.filter).toEqual({
      user: USER_ID,
      email: 'asha.test@example.com',
    });
    expect(operations[0].updateOne.update.$setOnInsert.notes).toBe('Same college, ECE');
    expect(operations[2].updateOne.update.$setOnInsert.relationshipType).toBe('college-senior');
  });

  it('skips contacts that already exist', async () => {
    existing = [{ email: 'asha.test@example.com' }];

    const { body } = await upload(CSV, '?dryRun=false').expect(200);

    expect(body.data.importedCount).toBe(2);
    expect(body.data.duplicates[0]).toMatchObject({ row: 2, reason: 'Already in your contacts' });
  });

  it('never imports someone on the Do Not Contact list', async () => {
    onList = [{ emailHash: hashEmail('asha.test@example.com') }];

    const { body } = await upload(CSV, '?dryRun=false').expect(200);
    const imported = bulkWrite.mock.calls[0][0].map((op) => op.updateOne.filter.email);

    expect(body.data.blocked).toEqual([{ row: 2, email: 'asha.test@example.com' }]);
    expect(body.data.importedCount).toBe(2);
    expect(imported).not.toContain('asha.test@example.com');
  });

  it('keeps row numbers right when there are blank rows', async () => {
    const { body } = await upload('name,email\n\n,\nA,bad\n').expect(200);

    expect(body.data.invalid).toEqual([expect.objectContaining({ row: 4 })]);
  });

  it('flags a row whose unquoted comma shifted the columns', async () => {
    const { body } = await upload('name,email\nA,a@example.com,extra\n').expect(200);

    expect(body.data.invalid[0].errors[0]).toContain('Too many columns');
  });

  it('rejects files it cannot read', async () => {
    await upload('company,notes\nX,Y\n').expect(400); // no name or email column
    await upload('name,email,fullName\nA,a@example.com,B\n').expect(400);
    await upload('name,email\n').expect(400); // header only
    await upload('name,email\n"unclosed,a@example.com\n').expect(400);
    await upload(Buffer.from([0x6e, 0xe9, 0x0a])).expect(400); // not UTF-8
    await upload(`name,email\n${'A,a@example.com\n'.repeat(501)}`).expect(400);
    await upload('x'.repeat(1024 * 1024 + 1)).expect(413);
    await upload(CSV, '?dryRun=maybe').expect(400);
    expect(bulkWrite).not.toHaveBeenCalled();
  });

  it('reads a file saved with a byte order mark and odd headings', async () => {
    const { body } = await upload('\uFEFFFULL_NAME,Email Address,constructor\nA,a@example.com,x\n')
      .expect(200);

    expect(body.data.readyCount).toBe(1);
    expect(body.data.ignoredColumns).toEqual(['constructor']);
  });
});