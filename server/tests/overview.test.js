import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { Campaign } from '../src/models/Campaign.js';
import { Contact } from '../src/models/Contact.js';
import { Message } from '../src/models/Message.js';
import { Schedule } from '../src/models/Schedule.js';
import { User } from '../src/models/User.js';

const USER = '507f1f77bcf86cd799439011';
const row = (n, extra) => ({
  _id: `6${String(n).padStart(23, '0')}`,
  campaign: 'c1c1c1c1c1c1c1c1c1c1c1c1',
  outreach: `a${String(n).padStart(23, '0')}`,
  contact: 'b1b1b1b1b1b1b1b1b1b1b1b1',
  draftVersion: 2,
  ...extra,
});

let queries;

// A stand-in for Schedule.find(...).sort(...).limit(...).lean()
const chain = (result, name) => {
  const link = { sort: () => link, limit: () => link, select: () => link, lean: async () => result };
  return (filter) => {
    queries.push({ name, filter });
    return link;
  };
};

beforeEach(() => {
  queries = [];
  const user = User.hydrate({ _id: USER, name: 'T', email: 't@example.com', tokenVersion: 0 });
  jest.spyOn(User, 'findById').mockImplementation(() => Object.assign(Promise.resolve(user), { select: async () => user }));
  jest.spyOn(Schedule, 'find').mockImplementation((filter) =>
    chain(
      filter.status.$in.includes('scheduled')
        ? [row(1, { status: 'scheduled', sendAt: new Date('2026-12-30T10:00:00Z') }), row(2, { status: 'running', sendAt: new Date('2026-12-30T09:00:00Z') })]
        : [row(3, { status: 'done', outcome: 'sent', sendAt: new Date('2026-12-29T10:00:00Z') })],
      'schedule'
    )(filter)
  );
  jest.spyOn(Campaign, 'find').mockImplementation(chain([{ _id: 'c1c1c1c1c1c1c1c1c1c1c1c1', name: 'Backend intern' }], 'campaign'));
  jest.spyOn(Contact, 'find').mockImplementation(chain([{ _id: 'b1b1b1b1b1b1b1b1b1b1b1b1', fullName: 'Asha Rao' }], 'contact'));
  jest.spyOn(Message, 'countDocuments').mockImplementation(async () => 3);
});

afterEach(() => jest.restoreAllMocks());

const session = () => `rf_session=${jwt.sign({ ver: 0 }, process.env.JWT_SECRET, { subject: USER, expiresIn: 60 })}`;

describe('GET /api/schedules', () => {
  it('needs a login', async () => {
    await request(app).get('/api/schedules').expect(401);
  });

  it('lists upcoming and recent schedules with names, and today\'s count against the limit', async () => {
    const res = await request(app).get('/api/schedules').set('Cookie', session()).expect(200);
    const { upcoming, recent, today } = res.body.data;

    expect(upcoming).toHaveLength(2);
    expect(upcoming[0]).toEqual({
      id: row(1)._id,
      campaignId: 'c1c1c1c1c1c1c1c1c1c1c1c1',
      outreachId: row(1).outreach,
      campaignName: 'Backend intern',
      contactName: 'Asha Rao',
      status: 'scheduled',
      sendAt: '2026-12-30T10:00:00.000Z',
      outcome: null,
      note: null,
      draftVersion: 2,
    });
    expect(recent).toHaveLength(1);
    expect(recent[0]).toMatchObject({ status: 'done', outcome: 'sent' });
    expect(today).toEqual({ sent: 3, limit: 50 });
  });

  it('shows a deleted campaign or contact in words instead of failing', async () => {
    Campaign.find.mockImplementation(chain([], 'campaign'));
    Contact.find.mockImplementation(chain([], 'contact'));
    const res = await request(app).get('/api/schedules').set('Cookie', session()).expect(200);
    expect(res.body.data.upcoming[0]).toMatchObject({ campaignName: 'Deleted campaign', contactName: 'Deleted contact' });
  });

  it('only ever reads the logged-in user\'s rows', async () => {
    await request(app).get('/api/schedules').set('Cookie', session()).expect(200);
    for (const { filter } of queries) expect(String(filter.user)).toBe(USER);
    expect(queries.map((q) => q.name).sort()).toEqual(['campaign', 'contact', 'schedule', 'schedule']);
  });

  it('exposes no draft text, tokens or runId', async () => {
    const res = await request(app).get('/api/schedules').set('Cookie', session()).expect(200);
    const text = JSON.stringify(res.body);
    expect(text).not.toMatch(/runId|body|token|subject/i);
  });
});
