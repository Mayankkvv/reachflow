// Must match the server (schedule.service.js): the server checks again and has the last word
export const MIN_MINUTES = 2
export const MAX_DAYS = 7

// Returns { sendAt (ISO with offset), error } for what the user typed
export function readChosenTime(value, now = new Date()) {
  if (!value) return { error: 'Choose a date and time.' }
  const date = new Date(value) // a value without an offset is read in the user's time zone
  if (Number.isNaN(date.getTime())) return { error: 'That is not a valid date and time.' }
  const lead = date.getTime() - now.getTime()
  if (lead < MIN_MINUTES * 60 * 1000) return { error: `Choose a time at least ${MIN_MINUTES} minutes from now.` }
  if (lead > MAX_DAYS * 24 * 60 * 60 * 1000) return { error: `Choose a time within the next ${MAX_DAYS} days.` }
  return { sendAt: date.toISOString() }
}

