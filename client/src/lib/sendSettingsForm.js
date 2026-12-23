// Days in the order people read them. The numbers are what the server uses (0 = Sunday)
export const DAYS = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
  { value: 0, label: 'Sunday' },
]

// The time zone of this browser, such as "Asia/Kolkata"
export function browserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

// Every zone the browser knows, plus the current value so it is always selectable
export function timeZoneChoices(current) {
  let zones = []
  try {
    zones = Intl.supportedValuesOf('timeZone')
  } catch {
    zones = []
  }
  return zones.includes(current) ? zones : [current, ...zones]
}

// Server settings -> form values. Settings never saved get this browser's time zone,
// because the server cannot know it. Nothing is stored until the user presses Save
export function toForm(settings) {
  return {
    timeZone: settings.saved ? settings.timeZone : browserTimeZone(),
    days: settings.days,
    startTime: settings.startTime,
    endTime: settings.endTime === '24:00' ? '18:00' : settings.endTime,
    untilMidnight: settings.endTime === '24:00',
    dailyLimit: String(settings.dailyLimit),
    minGapMinutes: String(settings.minGapMinutes),
  }
}

// Form values -> what the server expects
export function toPayload(form) {
  return {
    timeZone: form.timeZone,
    days: [...form.days].sort((a, b) => a - b),
    startTime: form.startTime,
    endTime: form.untilMidnight ? '24:00' : form.endTime,
    // Empty or not a number stays NaN-free: the server then says what is wrong
    dailyLimit: form.dailyLimit.trim() === '' ? null : Number(form.dailyLimit),
    minGapMinutes: form.minGapMinutes.trim() === '' ? null : Number(form.minGapMinutes),
  }
}
