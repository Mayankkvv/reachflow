import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { Campaign } from '../src/models/Campaign.js';
import { Outreach } from '../src/models/Outreach.js';
import { Resume } from '../src/models/Resume.js';
import { User } from '../src/models/User.js';

const USER_ID = '507f1f77bcf86cd799439011';
const CAMPAIGN_ID = '507f1f77bcf86cd799439044';
const RESUME_ID = '507f1f77bcf86cd799439022';
const VALID = { name: '  Backend intern  ', company: 'Acme', roleTitle: 'Software Engineer Intern' };

// A real Mongoose document that never touches a database
function makeCampaign(data) {
  const campaign = Campaign.hydrate({
    _id: CAMPAIGN_ID,
    user: USER_ID,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...data,
  });
  jest.spyOn(campaign, 'save').mockImplementation(async () => {
    await campaign.validate();
    return campaign;
  });
  return campaign;
}

// Fakes Resume.findOne(...).select(...)
function mockResume(resume) {
  return jest.spyOn(Resume, 'findOne').mockReturnValue({ select: async () => resume });
}

const myResume = () => Resume.hydrate({ _id: RESUME_ID, user: USER_ID, fileName: 'My Resume.pdf' });

let create;

beforeEach(() => {
  const user = User.hydrate({ _id: USER_ID, name: 'Test', email: 't@example.com', tokenVersion: 0 });
  jest.spyOn(User, 'findById').mockResolvedValue(user);
  create = jest.spyOn(Campaign, 'create').mockImplementation(async (data) => makeCampaign(data));
});

afterEach(() => jest.restoreAllMocks());

// Starts a request as the logged-in user
function call(method, url) {
  const token = jwt.sign({ ver: 0 }, process.env.JWT_SECRET, { subject: USER_ID, expiresIn: 60 });
  return request(app)
    [method](url)
    .set('Cookie', `rf_session=${token}`)
    .set('X-ReachFlow-Client', 'test');
}

// Fakes Campaign.find(...).sort().skip().limit()
function mockList(campaigns, total) {
  const query = {
    sort: jest.fn(() => query),
    skip: jest.fn(() => query),
    limit: jest.fn(async () => campaigns),
  };
  const find = jest.spyOn(Campaign, 'find').mockReturnValue(query);
  jest.spyOn(Campaign, 'countDocuments').mockResolvedValue(total);
  return { find, query };
}

describe('campaigns', () => {
  it('needs a login', async () => {
    await request(app).get('/api/campaigns').expect(401);
  });

  it('creates a campaign without a resume, with cleaned values and defaults', async () => {
    const findOne = jest.spyOn(Resume, 'findOne');

    const response = await call('post', '/api/campaigns').send(VALID).expect(201);

    expect(response.body.data.campaign).toMatchObject({
      name: 'Backend intern',
      status: 'active',
      resume: null,
    });
    expect(create.mock.calls[0][0]).toMatchObject({ user: USER_ID, resume: null });
    expect(findOne).not.toHaveBeenCalled();
  });

  it('attaches a resume only after checking that it is mine', async () => {
    const findOne = mockResume(myResume());

    const response = await call('post', '/api/campaigns')
      .send({ ...VALID, jobId: ' 12345 ', resumeId: RESUME_ID })
      .expect(201);

    expect(findOne).toHaveBeenCalledWith({ _id: RESUME_ID, user: USER_ID });
    expect(response.body.data.campaign.jobId).toBe('12345');
    expect(response.body.data.campaign.resume).toEqual({ id: RESUME_ID, fileName: 'My Resume.pdf' });
  });

  it('refuses a resume that belongs to someone else or does not exist', async () => {
    mockResume(null);

    const response = await call('post', '/api/campaigns')
      .send({ ...VALID, resumeId: RESUME_ID })
      .expect(400);

    expect(response.body.errors[0].field).toBe('resumeId');
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects bad input, including an attempt to choose the owner', async () => {
    const bad = [
      { company: 'Acme', roleTitle: 'Intern' },
      { ...VALID, jobUrl: 'javascript:alert(1)' },
      { ...VALID, status: 'deleted' },
      { ...VALID, resumeId: 'not-an-id' },
      { ...VALID, jobDescription: 'x'.repeat(10001) },
      { ...VALID, user: '507f1f77bcf86cd799439099' },
    ];

    for (const body of bad) await call('post', '/api/campaigns').send(body).expect(400);
    expect(create).not.toHaveBeenCalled();
  });

  it('lists only my campaigns, with a filter, pages and resume names in one query', async () => {
    const { find, query } = mockList(
      [
        makeCampaign({ ...VALID, resume: RESUME_ID }),
        makeCampaign({ ...VALID, _id: '507f1f77bcf86cd799439045', resume: RESUME_ID }),
        makeCampaign({ ...VALID, _id: '507f1f77bcf86cd799439046' }),
      ],
      11
    );
    const resumeFind = jest
      .spyOn(Resume, 'find')
      .mockReturnValue({ select: async () => [myResume()] });

    const response = await call('get', '/api/campaigns?status=active&page=2&limit=5').expect(200);

    expect(find.mock.calls[0][0]).toEqual({ user: USER_ID, status: 'active' });
    expect(query.skip).toHaveBeenCalledWith(5);
    expect(resumeFind).toHaveBeenCalledTimes(1);
    expect(resumeFind.mock.calls[0][0]).toEqual({ _id: { $in: [RESUME_ID] }, user: USER_ID });
    expect(response.body.data.campaigns.map((c) => c.resume?.fileName ?? null)).toEqual([
      'My Resume.pdf',
      'My Resume.pdf',
      null,
    ]);
    expect(response.body.data.pagination).toEqual({ page: 2, limit: 5, total: 11, totalPages: 3 });
  });

  it('rejects a bad query string', async () => {
    await call('get', '/api/campaigns?limit=1000').expect(400);
    await call('get', '/api/campaigns?status=deleted').expect(400);
    await call('get', '/api/campaigns?search=a').expect(400);
  });

  it('updates my campaign and replaces its resume', async () => {
    const campaign = makeCampaign({ ...VALID, resume: RESUME_ID });
    const findOne = jest.spyOn(Campaign, 'findOne').mockResolvedValue(campaign);

    // No resumeId in the body: the resume is cleared
    const response = await call('put', `/api/campaigns/${CAMPAIGN_ID}`)
      .send({ ...VALID, status: 'paused' })
      .expect(200);

    expect(findOne).toHaveBeenCalledWith({ _id: CAMPAIGN_ID, user: USER_ID });
    expect(campaign.save).toHaveBeenCalled();
    expect(response.body.data.campaign).toMatchObject({ status: 'paused', resume: null });
  });

  it('reads one campaign with its resume name', async () => {
    jest.spyOn(Campaign, 'findOne').mockResolvedValue(makeCampaign({ ...VALID, resume: RESUME_ID }));
    jest.spyOn(Resume, 'find').mockReturnValue({ select: async () => [myResume()] });

    const response = await call('get', `/api/campaigns/${CAMPAIGN_ID}`).expect(200);

    expect(response.body.data.campaign.resume.fileName).toBe('My Resume.pdf');
  });

  it('answers 404 for another user’s campaign or a bad ID', async () => {
    jest.spyOn(Campaign, 'findOne').mockResolvedValue(null);
    jest.spyOn(Campaign, 'findOneAndDelete').mockResolvedValue(null);

    await call('get', `/api/campaigns/${CAMPAIGN_ID}`).expect(404);
    await call('put', `/api/campaigns/${CAMPAIGN_ID}`).send(VALID).expect(404);
    await call('delete', `/api/campaigns/${CAMPAIGN_ID}`).expect(404);
    await call('delete', '/api/campaigns/not-an-id').expect(404);
  });

  it('deletes my campaign together with its outreach records', async () => {
    const remove = jest
      .spyOn(Campaign, 'findOneAndDelete')
      .mockResolvedValue(makeCampaign(VALID));
    const removeOutreach = jest.spyOn(Outreach, 'deleteMany').mockResolvedValue({ deletedCount: 3 });

    await call('delete', `/api/campaigns/${CAMPAIGN_ID}`).expect(200);

    expect(remove).toHaveBeenCalledWith({ _id: CAMPAIGN_ID, user: USER_ID });
    expect(removeOutreach).toHaveBeenCalledTimes(1);
    const filter = removeOutreach.mock.calls[0][0];
    expect(filter.user).toBe(USER_ID);
    expect(String(filter.campaign)).toBe(CAMPAIGN_ID);
  });
});