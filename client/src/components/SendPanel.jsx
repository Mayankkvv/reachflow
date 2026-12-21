import { Mail, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { readApiError } from '../api/errors.js'
import { getSendPreview, sendDraft } from '../api/send.js'
import { formatTime } from '../lib/draftOptions.js'

const formatSize = (bytes) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`)

// Sends ONE approved email, after a clear confirmation. It asks the server what would go
// out and whether anything blocks it. The server checks everything again when sending
export default function SendPanel({ campaignId, outreachId, draftId, onSent, onChanged }) {
  const [attempt, setAttempt] = useState(0) // raise it to load the preview again
  const [state, setState] = useState({ key: '' }) // last answer: { key, preview } or { key, error }
  const [confirming, setConfirming] = useState(false)
  const [sending, setSending] = useState(false)

  const key = `${draftId}:${attempt}`
  const current = state.key === key ? state : null

  useEffect(() => {
    const controller = new AbortController()

    getSendPreview(campaignId, outreachId, draftId, controller.signal)
      .then((preview) => setState({ key, preview }))
      .catch((failure) => {
        if (controller.signal.aborted) return
        setState({ key, error: readApiError(failure).message })
      })

    return () => controller.abort()
  }, [campaignId, outreachId, draftId, key])

  async function handleSend() {
    setSending(true)
    try {
      await sendDraft(campaignId, outreachId, draftId)
      onSent() // the page reloads and shows "Sent"
    } catch (failure) {
      // The page shows the message (the panel may give way to another one after the reload)
      const { message } = readApiError(failure)
      setConfirming(false)
      setAttempt((count) => count + 1) // the answer may have changed (failed, or maybe sent)
      onChanged?.(message)
    } finally {
      setSending(false)
    }
  }

  if (!current) return <p className="mt-6 text-sm text-slate-500" role="status">Checking if this email can be sent…</p>

  if (current.error) {
    return (
      <p role="alert" className="mt-6 text-sm text-red-700">
        {current.error}{' '}
        <button type="button" onClick={() => setAttempt((count) => count + 1)} className="text-indigo-600 underline">
          Try again
        </button>
      </p>
    )
  }

  const { preview } = current

  return (
    <section aria-label="Send this email" className="mt-6 rounded-lg border border-indigo-200 bg-indigo-50 p-5 text-sm">
      <p className="flex items-center gap-2 font-medium text-indigo-900">
        <Mail className="size-4" aria-hidden="true" />
        Send this email
      </p>

      <dl className="mt-3 grid grid-cols-[5rem_1fr] gap-x-3 gap-y-1 text-slate-800">
        <dt className="text-slate-500">From</dt>
        <dd className="break-words">{preview.from ?? 'Gmail is not connected'}</dd>
        <dt className="text-slate-500">To</dt>
        <dd className="break-words">{preview.to ?? '—'}</dd>
        <dt className="text-slate-500">Subject</dt>
        <dd className="break-words">{preview.subject ?? '—'}</dd>
        <dt className="text-slate-500">Attachment</dt>
        <dd className="break-words">
          {preview.attachment
            ? `${preview.attachment.fileName} · ${formatSize(preview.attachment.size)}`
            : 'No resume attached'}
        </dd>
      </dl>

      {preview.body && (
        <details className="mt-3">
          <summary className="cursor-pointer text-indigo-700">Read the exact text that will be sent</summary>
          <pre className="mt-2 max-h-72 overflow-auto rounded-md border border-slate-200 bg-white p-3 font-sans whitespace-pre-wrap break-words text-slate-800">
            {preview.body}
          </pre>
          <p className="mt-1 text-slate-600">
            The last two lines are added by ReachFlow to every email. They let the person ask not to hear from you again.
          </p>
        </details>
      )}

      {preview.previousAttempt && (
        <p className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
          An earlier try on {formatTime(preview.previousAttempt.at)} did not send the email.
          {preview.previousAttempt.note ? ` Reason: ${preview.previousAttempt.note}.` : ''} It is safe to try again.
        </p>
      )}

      {!preview.ready && (
        <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
          <p className="font-medium">This email cannot be sent yet</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {preview.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
          {preview.problems.some((problem) => /onnect Gmail/.test(problem)) && (
            <p className="mt-2">
              <Link to="/gmail" className="text-indigo-700 underline">Open the Gmail page</Link>
            </p>
          )}
        </div>
      )}

      {preview.ready && !confirming && (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700"
          >
            <Send className="size-4" aria-hidden="true" />
            Send email…
          </button>
        </div>
      )}

      {preview.ready && confirming && (
        <div className="mt-4 rounded-md border border-indigo-300 bg-white p-4">
          <p className="font-medium text-slate-900">Send this email to {preview.to} now?</p>
          <p className="mt-1 text-slate-700">
            It is sent immediately from {preview.from} and cannot be undone.
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleSend}
              disabled={sending}
              className="rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {sending ? 'Sending…' : 'Yes, send now'}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={sending}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 hover:bg-slate-50 disabled:opacity-60"
            >
              Cancel
            </button>
          </div>
          {sending && (
            <p role="status" className="mt-2 text-slate-600">
              Sending. Please do not close this page.
            </p>
          )}
        </div>
      )}
    </section>
  )
}
