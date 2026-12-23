import { CalendarClock } from 'lucide-react'
import { useState } from 'react'
import { cancelSchedule, createSchedule } from '../api/schedule.js'
import { readApiError } from '../api/errors.js'
import { formatTime } from '../lib/draftOptions.js'
import { Link } from 'react-router'
import { MAX_DAYS, MIN_MINUTES, readChosenTime } from '../lib/scheduleTime.js'

// What the user should read for each way a schedule can end
function describeEnd(schedule) {
  if (schedule.status === 'cancelled') return 'You cancelled the scheduled send. Nothing was sent.'
  if (schedule.status === 'missed') {
    return 'The time passed while the worker was not running, so nothing was sent. Start the worker and schedule it again.'
  }
  if (schedule.status === 'done' && schedule.outcome === 'refused') return 'Gmail refused the email. Nothing was sent.'
  if (schedule.status === 'done' && schedule.outcome === 'blocked') {
    return 'A safety check stopped the send at the scheduled time. Nothing was sent.'
  }
  return ''
}

// Approve "send this draft at this time". Nothing is sent now: the worker sends at that time,
// after checking everything again. The user can cancel until it starts
export default function SchedulePanel({ campaignId, outreachId, draftId, schedule, canSchedule, onChanged, onDone }) {
  const [value, setValue] = useState('')
  const [confirming, setConfirming] = useState(null) // { sendAt } once the time is accepted
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [problems, setProblems] = useState([])

  const waiting = schedule?.status === 'scheduled'
  const running = schedule?.status === 'running'
  const ended = schedule && !waiting && !running
  const endText = ended ? describeEnd(schedule) : ''

  function handleCheck() {
    const { sendAt, error: message } = readChosenTime(value)
    setError(message ?? '')
    setProblems([])
    setConfirming(message ? null : { sendAt })
  }

  async function handleConfirm() {
    setBusy(true)
    setError('')
    setProblems([])
    try {
      await createSchedule(campaignId, outreachId, draftId, confirming.sendAt)
      onChanged(`Scheduled for ${formatTime(confirming.sendAt)}. Nothing has been sent yet.`, true)
    } catch (failure) {
      const body = failure.response?.data
      setError(readApiError(failure).message)
      setProblems((body?.errors ?? []).filter((item) => item.field === 'problems').map((item) => item.message))
      setConfirming(null)
      if (failure.response?.status === 409) onDone() // the page may be out of date: reload it
    } finally {
      setBusy(false)
    }
  }

  async function handleCancel() {
    setBusy(true)
    setError('')
    try {
      await cancelSchedule(campaignId, outreachId)
      onChanged('Cancelled. Nothing was sent. The draft is approved again.', true)
    } catch (failure) {
      setError(readApiError(failure).message)
      onDone()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Schedule this email" className="mt-6 rounded-lg border border-indigo-200 bg-white p-5">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <CalendarClock className="size-5" aria-hidden="true" />
        Schedule for later
      </h2>

      {waiting && (
        <div className="mt-3 text-sm">
          <p role="status" className="rounded-md bg-indigo-50 px-3 py-2 text-indigo-900">
            Scheduled for <strong>{formatTime(schedule.sendAt)}</strong>. The email goes out then, only if the worker is
            running and every check still passes.
          </p>
          <p className="mt-2 text-slate-600">
            The draft is locked while it waits. Cancel to edit it or to send it now instead.
          </p>
          {schedule.canCancel && (
            <button
              type="button"
              onClick={handleCancel}
              disabled={busy}
              className="mt-3 rounded-md border border-slate-300 bg-white px-4 py-2 font-medium hover:bg-slate-50 disabled:opacity-60"
            >
              {busy ? 'Cancelling…' : 'Cancel the scheduled send'}
            </button>
          )}
        </div>
      )}

      {running && (
        <p role="status" className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          The worker is sending this email right now. It cannot be cancelled. Reload in a minute.
        </p>
      )}

      {endText && (
        <p role="status" className="mt-3 rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-700">
          {endText}
          {schedule.note ? ` (${schedule.note})` : ''}
        </p>
      )}

      {!waiting && !running && canSchedule && (
        <div className="mt-3 text-sm">
          <p className="text-slate-600">
            Choose when to send. It must be between {MIN_MINUTES} minutes and {MAX_DAYS} days from now. The worker
            (<code>npm run worker</code>) must be running at that time, and ReachFlow checks everything again before
            sending. Like every email, it ends with a short opt-out line. It must fall inside your <Link to="/settings/sending" className="text-indigo-700 underline">sending hours</Link>, and the daily limit and the gap between emails apply. <Link to="/scheduled" className="text-indigo-700 underline">See everything scheduled</Link>.
          </p>
          <label htmlFor="send-at" className="mt-3 block font-medium">
            Send at
          </label>
          <input
            id="send-at"
            type="datetime-local"
            value={value}
            onChange={(event) => {
              setValue(event.target.value)
              setConfirming(null)
              setError('')
            }}
            disabled={busy}
            className="mt-1 block w-full max-w-xs rounded-md border border-slate-300 px-3 py-2"
          />

          {!confirming && (
            <button
              type="button"
              onClick={handleCheck}
              disabled={busy}
              className="mt-3 inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              Schedule…
            </button>
          )}

          {confirming && (
            <div className="mt-3 rounded-md border border-indigo-200 bg-indigo-50 p-4">
              <p className="font-medium">Send this approved email on {formatTime(confirming.sendAt)}?</p>
              <p className="mt-1 text-slate-700">
                Nothing is sent now. You can cancel until it starts.
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={busy}
                  className="rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {busy ? 'Scheduling…' : 'Yes, schedule it'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(null)}
                  disabled={busy}
                  className="rounded-md border border-slate-300 bg-white px-4 py-2 hover:bg-slate-50 disabled:opacity-60"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {problems.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 rounded-md bg-amber-50 py-2 pl-8 pr-3 text-sm text-amber-900">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}

      {schedule?.history?.length > 0 && (
        <details className="mt-4 text-sm text-slate-600">
          <summary className="cursor-pointer">History</summary>
          <ul className="mt-1 space-y-1">
            {schedule.history.map((entry) => (
              <li key={`${entry.status}:${entry.at}`}>
                {formatTime(entry.at)} · {entry.status}
                {entry.note ? ` · ${entry.note}` : ''}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
