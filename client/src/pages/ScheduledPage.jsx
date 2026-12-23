import { CalendarClock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { readApiError } from '../api/errors.js'
import { getScheduleOverview } from '../api/schedules.js'
import { formatTime } from '../lib/draftOptions.js'

// What a finished row means, in plain words
function describe(item) {
  if (item.status === 'scheduled') return 'Waiting'
  if (item.status === 'running') return 'Sending now'
  if (item.status === 'cancelled') return 'Cancelled by you'
  if (item.status === 'missed') return 'Missed, nothing sent'
  if (item.outcome === 'sent') return 'Sent'
  if (item.outcome === 'unknown') return 'Check your Gmail Sent folder'
  if (item.outcome === 'refused') return 'Gmail refused, nothing sent'
  if (item.outcome === 'blocked') return 'Stopped by a check, nothing sent'
  return item.status
}

function Row({ item }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-4 py-3">
      <div className="min-w-0">
        <Link
          to={`/campaigns/${item.campaignId}/people/${item.outreachId}`}
          className="font-medium text-indigo-700 underline"
        >
          {item.contactName}
        </Link>
        <p className="text-sm text-slate-600">
          {item.campaignName} · draft version {item.draftVersion}
        </p>
        {item.note && <p className="text-sm text-slate-500">{item.note}</p>}
      </div>
      <div className="text-right text-sm">
        <p className="font-medium">{formatTime(item.sendAt)}</p>
        <p className="text-slate-600">{describe(item)}</p>
      </div>
    </li>
  )
}

export default function ScheduledPage() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getScheduleOverview(controller.signal)
      .then(setData)
      .catch((failure) => {
        if (!controller.signal.aborted) setError(readApiError(failure).message)
      })
    return () => controller.abort()
  }, [attempt])

  if (error) {
    return (
      <div role="alert">
        <p>{error}</p>
        <button
          type="button"
          onClick={() => {
            setError('')
            setAttempt((count) => count + 1)
          }}
          className="mt-3 text-indigo-600 underline"
        >
          Try again
        </button>
      </div>
    )
  }

  if (!data) return <p className="text-slate-500" role="status">Loading scheduled emails…</p>

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="flex items-center gap-2 text-2xl font-bold">
        <CalendarClock className="size-6" aria-hidden="true" />
        Scheduled emails
      </h1>
      <p className="mt-1 text-slate-600">
        Everything waiting to be sent, in every campaign. To change or cancel one, open the person.
      </p>

      <p role="status" className="mt-4 rounded-md bg-indigo-50 px-3 py-2 text-sm text-indigo-900">
        Today: {data.today.sent} of {data.today.limit} emails sent.{' '}
        <Link to="/settings/sending" className="underline">Sending settings</Link>
      </p>

      <h2 className="mt-6 text-lg font-semibold">Coming up</h2>
      {data.upcoming.length === 0 ? (
        <p className="mt-2 text-slate-600">Nothing is scheduled. Approve a draft, then choose "Schedule for later".</p>
      ) : (
        <ul aria-label="Coming up" className="mt-2 space-y-2">
          {data.upcoming.map((item) => <Row key={item.id} item={item} />)}
        </ul>
      )}

      <h2 className="mt-8 text-lg font-semibold">Recently finished</h2>
      {data.recent.length === 0 ? (
        <p className="mt-2 text-slate-600">Nothing yet.</p>
      ) : (
        <ul aria-label="Recently finished" className="mt-2 space-y-2">
          {data.recent.map((item) => <Row key={item.id} item={item} />)}
        </ul>
      )}
    </div>
  )
}
