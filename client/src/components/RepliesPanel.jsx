import { MailCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { checkReplies, getReplies } from '../api/replies.js'
import { readApiError } from '../api/errors.js'
import { formatTime } from '../lib/draftOptions.js'

const KIND_LABELS = {
  reply: { text: 'Reply', style: 'bg-emerald-50 text-emerald-700' },
  'auto-reply': { text: 'Automatic answer', style: 'bg-slate-100 text-slate-700' },
  bounce: { text: 'Could not be delivered', style: 'bg-red-50 text-red-700' },
}

// Shows what came back for a sent email, and lets the user ask Gmail to look again.
// Checking only READS the headers of this one email thread (never the text) and saves what it
// finds. It does not stop follow-ups, change the stage or add anyone to Do Not Contact
export default function RepliesPanel({ campaignId, outreachId }) {
  const [replies, setReplies] = useState(null) // null while loading
  const [lastCheckedAt, setLastCheckedAt] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState({ text: '', ok: true })

  useEffect(() => {
    const controller = new AbortController()
    getReplies(campaignId, outreachId, controller.signal)
      .then((data) => {
        setReplies(data.replies)
        setLastCheckedAt(data.lastCheckedAt)
      })
      .catch((failure) => {
        if (controller.signal.aborted) return
        setLoadError(readApiError(failure).message)
      })
    return () => controller.abort()
  }, [campaignId, outreachId])

  async function handleCheck() {
    setBusy(true)
    setResult({ text: '', ok: true })
    try {
      const answer = await checkReplies(campaignId, outreachId)
      setReplies(answer.replies)
      setLastCheckedAt(answer.checkedAt)
      setResult({ text: answer.message, ok: answer.found })
    } catch (failure) {
      setResult({ text: readApiError(failure).message, ok: false })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Replies" className="mt-6 rounded-lg border border-slate-200 bg-white p-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <MailCheck className="size-4" aria-hidden="true" />
        Replies
      </h2>

      {loadError && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {loadError}
        </p>
      )}

      {replies && replies.length === 0 && (
        <p className="mt-2 text-sm text-slate-600">Nothing has come back yet, as far as ReachFlow has checked.</p>
      )}

      {replies && replies.length > 0 && (
        <ul className="mt-3 space-y-2">
          {replies.map((reply) => {
            const label = KIND_LABELS[reply.kind] ?? KIND_LABELS.reply
            return (
              <li key={reply.id} className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
                <span className={`rounded-full px-2 py-0.5 text-xs ${label.style}`}>{label.text}</span>
                <span>from {reply.fromAddress}</span>
                <span className="text-slate-500">{formatTime(reply.receivedAt ?? reply.detectedAt)}</span>
              </li>
            )
          })}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleCheck}
          disabled={busy}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
        >
          {busy ? 'Checking Gmail…' : 'Check Gmail for replies'}
        </button>
        {result.text && (
          <p role={result.ok ? 'status' : 'alert'} className={`text-sm ${result.ok ? 'text-slate-600' : 'text-red-700'}`}>
            {result.text}
          </p>
        )}
      </div>

      <p className="mt-3 text-xs text-slate-500">
        {lastCheckedAt ? `Last checked ${formatTime(lastCheckedAt)}. ` : 'Not checked yet. '}
        While the worker is running, ReachFlow also looks by itself about every 30 minutes for a month after sending,
        until the person replies or the email bounces. It reads only the sender and labels of this one email thread,
        never what the message says. Nothing is sent, and no follow-up is stopped yet. To change Gmail permissions, go to the{' '}
        <Link to="/gmail" className="text-indigo-700 underline">
          Gmail page
        </Link>
        .
      </p>
    </section>
  )
}
