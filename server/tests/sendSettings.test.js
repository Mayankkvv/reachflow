import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { Message } from '../src/models/Message.js';
import { Schedule } from '../src/models/Schedule.js';
import { SendSettings } from '../src/models/SendSettings.js';
import { User } from '../src/models/User.js';
import { countForDay } from '../src/services/sendSettings.service.js';

const USER = '507f1f77bcf86cd799439011';
const H = { 'X-ReachFlow-Client': 'web' };
const GOOD = { timeZone: 'Asia/Kolkata', days: [5, 1, 3], startTime: '10:00', endTime: '17:30', dailyLimit: 12 };

let row; // the one settings row, or null
let lastUpdate;

beforeEach(() => {
  row = null;
  lastUpdate = null;
  const user = User.hydrate({ _id: USER, name: 'T', email: 't@example.com', tokenVersion: 0 });
  jest.spyOn(User, 'findById').mockImplementation(() => Object.assign(Promise.resolve(user), { select: async () => user }));
  jest.spyOn(SendSettings, 'findOne').mockImplementation(async () => row);
  jest.spyOn(SendSettings, 'findOneAndUpdate').mockImplementation(async (filter, update, options) => {
    lastUpdate = { filter, update, options };
    row = SendSettings.hydrate({ _id: '507f1f77bcf86cd799439022', user: filter.user, ...update.$set });
    await row.validate();
    return row;
  });
});

afterEach(() => jest.restoreAllMocks());

const session = () => `rf_session=${jwt.sign({ ver: 0 }, process.env.JWT_SECRET, { subject: USER, expiresIn: 60 })}`;
const get = () => request(app).get('/api/settings/sending').set('Cookie', session());
const put = (body) => request(app).put('/api/settings/sending').set('Cookie', session()).set(H).send(body);

describe('GET /api/settings/sending', () => {
  it('needs a login', async () => {
    await request(app).get('/api/settings/sending').expect(401);
  });

  it('gives the defaults when nothing was saved', async () => {
    const res = await get().expect(200);
    expect(res.body.data.settings).toEqual({
      timeZone: 'UTC',
      days: [1, 2, 3, 4, 5],
      startTime: '09:00',
      endTime: '18:00',
      dailyLimit: 20,
      saved: false,
      summary: 'Monday to Friday, 09:00 to 18:00 (UTC)',
      maxDailyLimit: 50,
    });
  });
});

describe('PUT /api/settings/sending', () => {
  it('needs a login and the client header', async () => {
    await request(app).put('/api/settings/sending').set(H).send(GOOD).expect(401);
    await request(app).put('/api/settings/sending').set('Cookie', session()).send(GOOD).expect(403);
    expect(lastUpdate).toBeNull();
  });

  it('saves the settings for the logged-in user, with the days in order', async () => {
    const res = await put(GOOD).expect(200);
    expect(lastUpdate.filter).toEqual({ user: USER });
    expect(lastUpdate.options).toMatchObject({ upsert: true, runValidators: true });
    expect(res.body.data.settings).toMatchObject({
      timeZone: 'Asia/Kolkata',
      days: [1, 3, 5],
      startTime: '10:00',
      endTime: '17:30',
      dailyLimit: 12,
      saved: true,
      summary: 'Monday, Wednesday, Friday, 10:00 to 17:30 (Asia/Kolkata)',
    });
    expect((await get().expect(200)).body.data.settings.saved).toBe(true);
  });

  it('ignores a user id sent in the body', async () => {
    await put({ ...GOOD, user: '000000000000000000000000' }).expect(400);
    expect(lastUpdate).toBeNull();
  });

  it.each([
    ['an unknown time zone', { timeZone: 'Mars/Olympus' }],
    ['no days', { days: [] }],
    ['a day that does not exist', { days: [1, 7] }],
    ['the same day twice', { days: [1, 1] }],
    ['a start time that is not a time', { startTime: '9am' }],
    ['an end time that is not a time', { endTime: '25:00' }],
    ['an end before the start', { startTime: '18:00', endTime: '09:00' }],
    ['an end equal to the start', { startTime: '09:00', endTime: '09:00' }],
    ['a start of 24:00', { startTime: '24:00', endTime: '24:00' }],
    ['a limit of 0', { dailyLimit: 0 }],
    ['a limit above the maximum', { dailyLimit: 51 }],
    ['a limit with decimals', { dailyLimit: 2.5 }],
    ['a limit as text', { dailyLimit: '10' }],
    ['an extra field', { favourite: 'yes' }],
  ])('refuses %s', async (_label, change) => {
    await put({ ...GOOD, ...change }).expect(400);
    expect(lastUpdate).toBeNull();
  });

  it('refuses a missing field', async () => {
    const { dailyLimit: _omit, ...rest } = GOOD;
    await put(rest).expect(400);
  });

  it('allows the whole day with 24:00 and the maximum limit', async () => {
    await put({ ...GOOD, startTime: '00:00', endTime: '24:00', dailyLimit: 50 }).expect(200);
  });
});

describe('countForDay', () => {
  const settings = { timeZone: 'Asia/Kolkata' };

  it('counts messages created during the local day', async () => {
    const spy = jest.spyOn(Message, 'countDocuments').mockImplementation(async () => 4);
    const at = new Date(Date.now() - 60 * 1000);
    const result = await countForDay(USER, settings, at);
    expect(result).toEqual({ used: 4, planned: 0 });
    const filter = spy.mock.calls[0][0];
    expect(filter.user).toBe(USER);
    expect(filter.createdAt.$gte <= at && at < filter.createdAt.$lt).toBe(true);
  });

  it('does not look at schedules for a moment that is not in the future', async () => {
    jest.spyOn(Message, 'countDocuments').mockImplementation(async () => 0);
    const spy = jest.spyOn(Schedule, 'countDocuments').mockImplementation(async () => 7);
    expect((await countForDay(USER, settings, new Date())).planned).toBe(0);
    expect(spy).not.toHaveBeenCalled();
  });

  it('adds schedules of the same local day for a future moment, without the one being checked', async () => {
    jest.spyOn(Message, 'countDocuments').mockImplementation(async () => 1);
    const spy = jest.spyOn(Schedule, 'countDocuments').mockImplementation(async () => 2);
    const result = await countForDay(USER, settings, new Date(Date.now() + 3 * 24 * 60 * 60 * 1000), {
      exceptOutreach: 'abc',
    });
    expect(result).toEqual({ used: 1, planned: 2 });
    expect(spy.mock.calls[0][0]).toMatchObject({ user: USER, status: { $in: ['scheduled', 'running'] }, outreach: { $ne: 'abc' } });
  });
});
