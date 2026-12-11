import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.js';
import { User } from '../src/models/User.js';

let user;
let save;

// A real Mongoose document, with only the database calls replaced
beforeEach(() => {
  user = User.hydrate(
    { _id: '507f1f77bcf86cd799439011', name: 'Test', email: 't@example.com', tokenVersion: 0 },
    { passwordHash: 0 }
  );
  save = jest.spyOn(user, 'save').mockImplementation(async () => {
    await user.validate();
    return user;
  });
  jest.spyOn(User, 'findById').mockImplementation(() =>
    Object.assign(Promise.resolve(user), { select: async () => user })
  );
});

afterEach(() => jest.restoreAllMocks());

const sessionCookie = () =>
  `rf_session=${jwt.sign({ ver: 0 }, process.env.JWT_SECRET, {
    subject: '507f1f77bcf86cd799439011',
    expiresIn: 60,
  })}`;

const getProfile = () => request(app).get('/api/profile').set('Cookie', sessionCookie());

const putProfile = (body) =>
  request(app)
    .put('/api/profile')
    .set('Cookie', sessionCookie())
    .set('X-ReachFlow-Client', 'test')
    .send(body);

describe('master profile', () => {
  it('needs a login', async () => {
    await request(app).get('/api/profile').expect(401);
    await request(app).put('/api/profile').set('X-ReachFlow-Client', 'test').send({}).expect(401);
  });

  it('returns null before anything is saved', async () => {
    const response = await getProfile().expect(200);

    expect(response.body.data.profile).toBeNull();
  });

  it('saves a profile, trimming text and removing repeated skills', async () => {
    const response = await putProfile({
      fullName: '  Test Person ',
      skills: ['React', 'react', 'Node.js'],
      projects: [{ name: 'Sample', achievements: ['Did a thing'] }],
    }).expect(200);

    const { profile } = response.body.data;
    expect(profile.fullName).toBe('Test Person');
    expect(profile.skills).toEqual(['React', 'Node.js']);
    expect(profile.projects[0].name).toBe('Sample');
    expect(profile.links.github).toBe('');
    expect(save).toHaveBeenCalledTimes(1);

    const again = await getProfile().expect(200);
    expect(again.body.data.profile.fullName).toBe('Test Person');
  });

  it('rejects unsafe links and impossible dates', async () => {
    const response = await putProfile({
      fullName: 'Test',
      links: { github: 'javascript:alert(1)' },
      experience: [{ title: 'Intern', organization: 'X', startDate: '2026-05', endDate: '2026-01' }],
    }).expect(400);

    const fields = response.body.errors.map((error) => error.field);
    expect(fields).toEqual(expect.arrayContaining(['links.github', 'experience.0.endDate']));
    expect(save).not.toHaveBeenCalled();
  });

  it('rejects unknown fields and a missing name', async () => {
    await putProfile({ fullName: 'Test', userId: 'someone-else' }).expect(400);
    await putProfile({}).expect(400);
    expect(save).not.toHaveBeenCalled();
  });
});