import { describe, expect, it } from '@jest/globals';
import {
  DEFAULT_SETTINGS,
  describeWindow,
  isInWindow,
  isValidTimeZone,
  localDayBounds,
  minutesOf,
  zonedParts,
} from '../src/utils/sendWindow.js';

const HOUR = 60 * 60 * 1000;
const office = { timeZone: 'Asia/Kolkata', days: [1, 2, 3, 4, 5], startTime: '09:00', endTime: '18:00' };

describe('minutesOf', () => {
  it.each([
    ['00:00', 0],
    ['09:30', 570],
    ['23:59', 1439],
    ['24:00', 1440],
  ])('reads %s', (text, minutes) => expect(minutesOf(text)).toBe(minutes));

  it.each(['9:30', '24:01', '25:00', '12:60', '', 'noon', null, undefined, 930])('rejects %p', (text) => {
    expect(minutesOf(text)).toBeNull();
  });
});

describe('isValidTimeZone', () => {
  it('accepts real zones and refuses the rest', () => {
    expect(isValidTimeZone('Asia/Kolkata')).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
    expect(isValidTimeZone('')).toBe(false);
    expect(isValidTimeZone(5)).toBe(false);
  });
});

describe('zonedParts', () => {
  it('gives the wall-clock time of the zone', () => {
    // 2026-12-21 (Monday) 04:30 UTC is 10:00 in Kolkata
    expect(zonedParts(new Date('2026-12-21T04:30:00Z'), 'Asia/Kolkata')).toEqual({
      year: 2026, month: 12, day: 21, weekday: 1, minute: 600,
    });
  });

  it('can be a different day than UTC', () => {
    // 20:00 UTC on Sunday is 01:30 on Monday in Kolkata
    const p = zonedParts(new Date('2026-12-20T20:00:00Z'), 'Asia/Kolkata');
    expect(p.weekday).toBe(1);
    expect(p.minute).toBe(90);
  });

  it('shows midnight as 0, not 24', () => {
    expect(zonedParts(new Date('2026-12-21T00:00:00Z'), 'UTC').minute).toBe(0);
  });
});

describe('isInWindow', () => {
  it.each([
    ['2026-12-21T03:30:00Z', true], // Monday 09:00 Kolkata: the start is inside
    ['2026-12-21T12:29:00Z', true], // Monday 17:59: inside
    ['2026-12-21T12:30:00Z', false], // Monday 18:00: the end is outside
    ['2026-12-21T03:29:00Z', false], // Monday 08:59
    ['2026-12-20T06:00:00Z', false], // Sunday 11:30
    ['2026-12-19T06:00:00Z', false], // Saturday 11:30
    ['2026-12-18T06:00:00Z', true], // Friday 11:30
  ])('%s -> %s', (time, expected) => expect(isInWindow(office, new Date(time))).toBe(expected));

  it('uses the zone of the user, not of the server', () => {
    // 10:00 UTC Monday is inside 09-18 in UTC and outside it in Los Angeles (02:00)
    const moment = new Date('2026-12-21T10:00:00Z');
    expect(isInWindow({ ...office, timeZone: 'UTC' }, moment)).toBe(true);
    expect(isInWindow({ ...office, timeZone: 'America/Los_Angeles' }, moment)).toBe(false);
  });

  it('allows the whole day with 00:00 to 24:00', () => {
    const allDay = { timeZone: 'UTC', days: [0, 1, 2, 3, 4, 5, 6], startTime: '00:00', endTime: '24:00' };
    expect(isInWindow(allDay, new Date('2026-12-21T23:59:00Z'))).toBe(true);
    expect(isInWindow(allDay, new Date('2026-12-22T00:00:00Z'))).toBe(true);
  });

  it('allows nothing when no day is chosen', () => {
    expect(isInWindow({ ...office, days: [] }, new Date('2026-12-21T05:00:00Z'))).toBe(false);
  });
});

describe('localDayBounds', () => {
  it('is local midnight to local midnight', () => {
    const { start, end } = localDayBounds(new Date('2026-12-21T10:00:00Z'), 'Asia/Kolkata');
    expect(start.toISOString()).toBe('2026-12-20T18:30:00.000Z');
    expect(end.toISOString()).toBe('2026-12-21T18:30:00.000Z');
  });

  it('puts a late-evening UTC moment into the NEXT day in Kolkata', () => {
    const { start } = localDayBounds(new Date('2026-12-21T20:00:00Z'), 'Asia/Kolkata');
    expect(start.toISOString()).toBe('2026-12-21T18:30:00.000Z');
  });

  it('is 24 hours in UTC', () => {
    const { start, end } = localDayBounds(new Date('2026-12-21T10:00:00Z'), 'UTC');
    expect(end - start).toBe(24 * HOUR);
  });

  it('is 23 hours on the day the clocks go forward and 25 when they go back', () => {
    const spring = localDayBounds(new Date('2026-03-08T18:00:00Z'), 'America/New_York');
    expect((spring.end - spring.start) / HOUR).toBe(23);
    const autumn = localDayBounds(new Date('2026-11-01T18:00:00Z'), 'America/New_York');
    expect((autumn.end - autumn.start) / HOUR).toBe(25);
  });

  it('always contains the moment it was asked about', () => {
    for (const zone of ['Asia/Kolkata', 'America/New_York', 'Pacific/Auckland', 'UTC']) {
      for (let day = 0; day < 40; day += 1) {
        const moment = new Date(Date.UTC(2026, 2, 1 + day, 13, 7));
        const { start, end } = localDayBounds(moment, zone);
        expect(moment >= start && moment < end).toBe(true);
      }
    }
  });
});

describe('describeWindow', () => {
  it('writes a range for consecutive days', () => {
    expect(describeWindow(office)).toBe('Monday to Friday, 09:00 to 18:00 (Asia/Kolkata)');
  });
  it('lists days that are not consecutive', () => {
    expect(describeWindow({ ...office, days: [1, 3, 6] })).toBe('Monday, Wednesday, Saturday, 09:00 to 18:00 (Asia/Kolkata)');
  });
  it('names a single day', () => {
    expect(describeWindow({ ...office, days: [2] })).toBe('Tuesday, 09:00 to 18:00 (Asia/Kolkata)');
  });
});

describe('defaults', () => {
  it('are small and cautious', () => {
    expect(DEFAULT_SETTINGS.dailyLimit).toBe(20);
    expect(DEFAULT_SETTINGS.days).toEqual([1, 2, 3, 4, 5]);
  });
});
