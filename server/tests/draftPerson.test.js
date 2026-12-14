import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { Campaign } from '../src/models/Campaign.js';
import { Contact } from '../src/models/Contact.js';
import { Draft } from '../src/models/Draft.js';
import { Outreach } from '../src/models/Outreach.js';
import { Suppression } from '../src/models/Suppression.js';
import { User } from '../src/models/User.js';
import { hashEmail } from '../src/services/suppression.service.js';

const USER_ID = '507f1f77bcf86cd799439011';
const CAMPAIGN_ID = '507f1f77bcf86cd799439044';
const OUTREACH_ID = '507f1f77bcf86cd799439055';
const CONTACT_ID = '507f1f77bcf86cd799439031';
const URL = `/api/campaigns/${CAMPAIGN_ID}/outreach/${OUTREACH_ID}/drafts`;

let contact;
let onList;

beforeEach(() => {
  const user = User.hydrate({ _id: USER_ID, name: 'Test', email: 't@example.com', tokenVersion: 0 });
  contact = Contact.hydrate({
    _id: CONTACT_ID,
    user: USER_ID,
    fullName: 'Asha Rao',
    email: 'asha@secret-company.com',
    company: 'Acme',
    jobTitle: 'Engineer',
    relationshipType: 'alumni',
    notes: 'private note',
    status: 'active',
  });
  onList = [];

  jest.spyOn(User, 'findById').mockImplementation(() =>
    Object.assign(Promise.resolve(user), { select: async () => user })
  );
  jest.spyOn(Campaign, 'findOne').mockResolvedValue(
    Campaign.hydrate({ _id: CAMPAIGN_ID, user: USER_ID, name: 'B', company: 'Acme', roleTitle: 'R', status: 'active' })
  );
  jest.spyOn(Outreach, 'findOne').mockResolvedValue(
    Outreach.hydrate({ _id: OUTREACH_ID, user: USER_ID, campaign: CAMPAIGN_ID, contact: CONTACT_ID, stage: 'new' })
  );
  jest.spyOn(Contact, 'findOne').mockImplementation(async () => contact);
  jest.spyOn(Suppression, 'find').mockImplementation(() => ({ select: async () => onList }));
  jest.spyOn(Draft, 'find').mockImplementation(() => ({ sort: () => ({ limit: async () => [] }) }));
});

afterEach(() => jest.restoreAllMocks());

function get() {
  const token = jwt.sign({ ver: 0 }, process.env.JWT_SECRET, { subject: USER_ID, expiresIn: 60 });
  return request(app).get(URL).set('Cookie', `rf_session=${token}`);
}

describe('who the drafts are for', () => {
  it('returns the person even when there are no drafts yet', async () => {
    const res = await get().expect(200);

    expect(res.body.data.drafts).toEqual([]);
    expect(res.body.data.person).toEqual({
      outreachId: OUTREACH_ID,
      stage: 'new',
      contact: {
        id: CONTACT_ID,
        fullName: 'Asha Rao',
        company: 'Acme',
        jobTitle: 'Engineer',
        relationshipType: 'alumni',
        status: 'active',
        doNotContact: false,
      },
    });
  });

  it('shows the Do Not Contact flag, and never the email address or the notes', async () => {
    onList = [{ emailHash: hashEmail('asha@secret-company.com') }];

    const res = await get().expect(200);

    expect(res.body.data.person.contact.doNotContact).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain('secret-company');
    expect(JSON.stringify(res.body)).not.toContain('private note');
  });

  it('still answers when the contact was deleted', async () => {
    contact = null;

    const res = await get().expect(200);
    expect(res.body.data.person.contact).toBeNull();
  });
});