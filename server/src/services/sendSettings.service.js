import { Message } from '../models/Message.js';
import { Schedule } from '../models/Schedule.js';
import { SendSettings } from '../models/SendSettings.js';
import { DEFAULT_SETTINGS, MAX_DAILY_LIMIT, describeWindow, localDayBounds } from '../utils/sendWindow.js';

const pick = (row) => ({
  timeZone: row.timeZone,
  days: [...row.days].sort((a, b) => a - b),
  startTime: row.startTime,
  endTime: row.endTime,
  dailyLimit: row.dailyLimit,
  minGapMinutes: row.minGapMinutes,
});

// The user's settings, or the defaults if they never saved any
export async function loadSettings(userId) {
  const row = await SendSettings.findOne({ user: userId });
  return row ? { ...pick(row), saved: true } : { ...DEFAULT_SETTINGS, days: [...DEFAULT_SETTINGS.days], saved: false };
}

// What the browser sees
export async function getSettings(userId) {
  const settings = await loadSettings(userId);
  return { ...settings, summary: describeWindow(settings), maxDailyLimit: MAX_DAILY_LIMIT };
}

export async function saveSettings(userId, input) {
  const row = await SendSettings.findOneAndUpdate(
    { user: userId },
    { $set: { ...input, days: [...input.days].sort((a, b) => a - b) } },
    { new: true, upsert: true, runValidators: true }
  );
  const settings = { ...pick(row), saved: true };
  return { ...settings, summary: describeWindow(settings), maxDailyLimit: MAX_DAILY_LIMIT };
}

// How many emails count against the limit for the user's calendar day that contains `at`:
//  - emails already taken for sending that day (sent, sending, or maybe sent. A refused one does not count)
//  - and, when `at` is still in the future, emails other people are scheduled to receive that day
// `exceptOutreach` leaves out the email being checked, so it does not count against itself
export async function countForDay(userId, settings, at, { exceptOutreach } = {}) {
  const { start, end } = localDayBounds(at, settings.timeZone);

  const used = await Message.countDocuments({
    user: userId,
    status: { $in: ['sending', 'sent', 'unknown'] },
    createdAt: { $gte: start, $lt: end },
  });

  let planned = 0;
  if (at.getTime() > Date.now()) {
    const filter = { user: userId, status: { $in: ['scheduled', 'running'] }, sendAt: { $gte: start, $lt: end } };
    if (exceptOutreach) filter.outreach = { $ne: exceptOutreach };
    planned = await Schedule.countDocuments(filter);
  }
  return { used, planned };
}

// How many other emails are sent, sending, or scheduled less than `gapMs` away from `at`
// (exactly `gapMs` away is allowed). Schedules only matter for a time that is still ahead:
// when the worker is sending right now, the other schedules are not "near" in any way that matters
export async function countNearby(userId, at, gapMs, { exceptOutreach, includeSchedules } = {}) {
  const from = new Date(at.getTime() - gapMs);
  const to = new Date(at.getTime() + gapMs);

  const messageFilter = {
    user: userId,
    status: { $in: ['sending', 'sent', 'unknown'] },
    createdAt: { $gt: from, $lt: to },
  };
  if (exceptOutreach) messageFilter.outreach = { $ne: exceptOutreach };
  let near = await Message.countDocuments(messageFilter);

  if (includeSchedules) {
    const scheduleFilter = { user: userId, status: { $in: ['scheduled', 'running'] }, sendAt: { $gt: from, $lt: to } };
    if (exceptOutreach) scheduleFilter.outreach = { $ne: exceptOutreach };
    near += await Schedule.countDocuments(scheduleFilter);
  }
  return near;
}
