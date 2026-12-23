// Pure helpers for "when may ReachFlow send?". No database, no clock of their own:
// every function takes the moment to look at, so tests can use fixed times.

// Anyone may set a limit up to this. It keeps personal outreach small and Gmail happy
export const MAX_DAILY_LIMIT = 50;
// Minimum time between two emails, in minutes. 0 switches the gap off
export const MAX_GAP_MINUTES = 240;
export const DEFAULT_SETTINGS = Object.freeze({
  timeZone: 'UTC',
  days: [1, 2, 3, 4, 5], // 0 = Sunday ... 6 = Saturday
  startTime: '09:00',
  endTime: '18:00',
  dailyLimit: 20,
  minGapMinutes: 5,
});

// Is this a real IANA time zone name such as "Asia/Kolkata"?
export function isValidTimeZone(name) {
  if (typeof name !== 'string' || !name.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

// "09:30" -> 570 minutes after midnight. "24:00" (the end of the day) -> 1440. Anything else -> null
export function minutesOf(time) {
  if (time === '24:00') return 24 * 60;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(time));
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

const WEEKDAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

// The wall-clock time in that zone: { year, month, day, weekday, minute (since midnight) }
export function zonedParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type).value;
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    weekday: WEEKDAYS[get('weekday')],
    minute: Number(get('hour')) * 60 + Number(get('minute')),
  };
}

// How far ahead of UTC the zone is at that moment, in milliseconds
function offsetAt(date, timeZone) {
  const p = zonedParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, 0, 0, 0) + p.minute * 60 * 1000;
  return asUtc - Math.floor(date.getTime() / 60000) * 60000;
}

// [start, end) of the calendar day (in that zone) that contains the moment, as Dates
export function localDayBounds(date, timeZone) {
  const p = zonedParts(date, timeZone);
  const guess = Date.UTC(p.year, p.month - 1, p.day, 0, 0, 0);
  // Two passes, so a day on which the clocks change still lands on local midnight
  let start = guess - offsetAt(new Date(guess), timeZone);
  start = guess - offsetAt(new Date(start), timeZone);
  const next = Date.UTC(p.year, p.month - 1, p.day + 1, 0, 0, 0);
  let end = next - offsetAt(new Date(next), timeZone);
  end = next - offsetAt(new Date(end), timeZone);
  return { start: new Date(start), end: new Date(end) };
}

// Is this moment inside the user's sending days and hours?
// The end time itself is outside: 09:00 to 18:00 allows 17:59, not 18:00
export function isInWindow(settings, date) {
  const p = zonedParts(date, settings.timeZone);
  if (!settings.days.includes(p.weekday)) return false;
  return p.minute >= minutesOf(settings.startTime) && p.minute < minutesOf(settings.endTime);
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// One sentence the user can read: "Monday to Friday, 09:00 to 18:00 (Asia/Kolkata)"
export function describeWindow(settings) {
  const days = [...settings.days].sort((a, b) => a - b);
  const consecutive = days.length > 2 && days.every((day, index) => index === 0 || day === days[index - 1] + 1);
  const dayText = consecutive
    ? `${DAY_NAMES[days[0]]} to ${DAY_NAMES[days.at(-1)]}`
    : days.map((day) => DAY_NAMES[day]).join(', ');
  return `${dayText}, ${settings.startTime} to ${settings.endTime} (${settings.timeZone})`;
}
