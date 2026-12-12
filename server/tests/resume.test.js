import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { Campaign } from '../src/models/Campaign.js';
import { Resume } from '../src/models/Resume.js';
import { User } from '../src/models/User.js';

const USER_ID = '507f1f77bcf86cd799439011';
const RESUME_ID = '507f1f77bcf86cd799439022';
const PDF = Buffer.from('%PDF-1.4\n% test file\n%%EOF\n');

let create;

// Only the database calls are replaced
beforeEach(() => {
  const user = User.hydrate({ _id: USER_ID, name: 'Test', email: 't@example.com', tokenVersion: 0 });
  jest.spyOn(User, 'findById').mockResolvedValue(user);
  jest.spyOn(Resume, 'countDocuments').mockResolvedValue(0);
  // No campaign uses the resume unless a test says so
  jest.spyOn(Campaign, 'countDocuments').mockResolvedValue(0);
  create = jest.spyOn(Resume, 'create').mockImplementation(async (data) => {
    const resume = Resume.hydrate({ _id: RESUME_ID, ...data, createdAt: new Date() });
    await resume.validate();
    return resume;
  });
});

afterEach(() => jest.restoreAllMocks());

const cookie = () =>
  `rf_session=${jwt.sign({ ver: 0 }, process.env.JWT_SECRET, { subject: USER_ID, expiresIn: 60 })}`;

const upload = (buffer, fileName = 'My Resume.pdf') =>
  request(app)
    .post('/api/resumes')
    .set('Cookie', cookie())
    .set('X-ReachFlow-Client', 'test')
    .attach('resume', buffer, fileName);

describe('resumes', () => {
  it('needs a login', async () => {
    await request(app).get('/api/resumes').expect(401);
  });

  it('saves a PDF and never returns the file bytes', async () => {
    const response = await upload(PDF).expect(201);

    expect(response.body.data.resume).toEqual({
      id: RESUME_ID,
      fileName: 'My Resume.pdf',
      size: PDF.length,
      uploadedAt: expect.any(String),
    });
    expect(create.mock.calls[0][0].user).toBe(USER_ID);
  });

  it('rejects a file that is not really a PDF', async () => {
    await upload(Buffer.from('<html></html>'), 'fake.pdf').expect(400);
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects a file over 2 MB', async () => {
    const big = Buffer.concat([PDF, Buffer.alloc(2 * 1024 * 1024)]);
    await upload(big).expect(413);
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects a missing file and a wrong field name', async () => {
    const send = () =>
      request(app).post('/api/resumes').set('Cookie', cookie()).set('X-ReachFlow-Client', 'test');

    await send().expect(400);
    await send().attach('cv', PDF, 'a.pdf').expect(400);
  });

  it('stops at five resumes', async () => {
    Resume.countDocuments.mockResolvedValue(5);
    await upload(PDF).expect(409);
  });

  it('reports the same file uploaded twice', async () => {
    create.mockRejectedValue(Object.assign(new Error('duplicate'), { code: 11000 }));
    await upload(PDF).expect(409);
  });

  it('downloads only a file owned by the logged-in user', async () => {
    const findOne = jest.spyOn(Resume, 'findOne').mockReturnValue({
      select: async () => ({ fileName: 'My Resume.pdf', data: PDF }),
    });

    const response = await request(app)
      .get(`/api/resumes/${RESUME_ID}/file`)
      .set('Cookie', cookie())
      .expect(200);

    expect(findOne).toHaveBeenCalledWith({ _id: RESUME_ID, user: USER_ID });
    expect(response.headers['content-type']).toBe('application/pdf');
    expect(response.headers['content-disposition']).toContain('attachment');
  });

  it('refuses to delete a resume that a campaign uses', async () => {
    const remove = jest.spyOn(Resume, 'findOneAndDelete');
    const count = Campaign.countDocuments.mockResolvedValue(2);

    const response = await request(app)
      .delete(`/api/resumes/${RESUME_ID}`)
      .set('Cookie', cookie())
      .set('X-ReachFlow-Client', 'test')
      .expect(409);

    expect(count).toHaveBeenCalledWith({ user: USER_ID, resume: RESUME_ID });
    expect(response.body.message).toContain('2 campaigns');
    expect(remove).not.toHaveBeenCalled();
  });

  it('answers 404 for another user’s file or a bad ID', async () => {
    jest.spyOn(Resume, 'findOneAndDelete').mockResolvedValue(null);
    const remove = (id) =>
      request(app)
        .delete(`/api/resumes/${id}`)
        .set('Cookie', cookie())
        .set('X-ReachFlow-Client', 'test');

    await remove(RESUME_ID).expect(404);
    await remove('not-an-id').expect(404);
  });
});