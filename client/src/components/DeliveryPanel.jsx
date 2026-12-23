import { MailQuestion } from 'lucide-react'
import { useState } from 'react'
import { readApiError } from '../api/errors.js'
import { resolveDelivery } from '../api/delivery.js'
import { formatTime } from '../lib/draftOptions.js'

// Shown when ReachFlow could not confirm whether an email was sent (or a send never finished).
// ReachFlow can only send, not read your mailbox, so YOU check the Gmail Sent folder and say
// what you found. Nothing is sent from here
export default function DeliveryPanel({ delivery, campaignId, outreachId, onResolved, onReload }) {
  const [choice, setChoice] = useState('') // "", "sent" or "not-sent"
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleConfirm() {
    setBusy(true)
    setError('')
    try {
      const result = await resolveDelivery(campaignId, outreachId, choice)
      onResolved(result.message)
    } catch (failure) {
      setError(readApiError(failure).message)
      setChoice('')
    } finally {
      setBusy(false)
    }
  }

  // A recent send that has not finished: wait, do not guess
  if (delivery.inProgress) {
    return (
      <section aria-label="Email in progress" className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
        <p className="font-medium">A send for this person is in progress</p>
        <p className="mt-1">
          Wait a minute and reload. If it is still stuck after about five minutes, you will be able to check your Gmail Sent folder here.
        </p>
        <button type="button" onClick={onReload} className="mt-3 rounded-md border border-amber-300 bg-white px-3 py-1.5 hover:bg-amber-100">
          Reload
        </button>
      </section>
    )
  }

  const sentFolder = `https://mail.google.com/mail/?authuser=${encodeURIComponent(delivery.from)}#sent`

  return (
    <section aria-label="Check your Gmail Sent folder" className="mt-6 rounded-lg border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
      <p className="flex items-center gap-2 font-medium">
        <MailQuestion className="size-4" aria-hidden="true" />
        We could not confirm this email
      </p>
      <p className="mt-2">
        The email to {delivery.to} (subject: &ldquo;{delivery.subject}&rdquo;) may or may not have been sent
        {delivery.at ? ` around ${formatTime(delivery.at)}` : ''}. ReachFlow will not send it again by itself, and it does not search through
        your mailbox, so please check:
      </p>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        <li>
          Open your{' '}
          <a href={sentFolder} target="_blank" rel="noopener noreferrer" className="text-indigo-700 underline">
            Gmail Sent folder
          </a>{' '}
          ({delivery.from}).
        </li>
        <li>Search for the recipient or the subject.</li>
        <li>If you only just tried, wait a few minutes before deciding it is not there.</li>
      </ol>

      {error && (
        <p role="alert" className="mt-3 text-red-700">
          {error}
        </p>
      )}

      {!choice && (
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" onClick={() => setChoice('sent')} className="rounded-md bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700">
            I found it. It was sent
          </button>
          <button type="button" onClick={() => setChoice('not-sent')} className="rounded-md border border-slate-300 bg-white px-4 py-2 font-medium text-slate-900 hover:bg-slate-50">
            It is not there. It was not sent
          </button>
        </div>
      )}

      {choice && (
        <div className="mt-4 rounded-md border border-amber-300 bg-white p-4 text-slate-900">
          <p className="font-medium">
            {choice === 'sent' ? 'Mark this email as sent?' : 'Mark this email as NOT sent?'}
          </p>
          <p className="mt-1 text-slate-700">
            {choice === 'sent'
              ? 'ReachFlow will treat this person as emailed and will never send them this email again. Replies to it cannot be tracked automatically later, because ReachFlow never received Gmail’s ids for it.'
              : 'This allows you to send the email again. If it was in fact sent, this person will receive it twice.'}
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleConfirm}
              disabled={busy}
              className="rounded-md bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {busy ? 'Saving…' : choice === 'sent' ? 'Yes, it was sent' : 'Yes, it was not sent'}
            </button>
            <button
              type="button"
              onClick={() => setChoice('')}
              disabled={busy}
              className="rounded-md border border-slate-300 bg-white px-4 py-2 hover:bg-slate-50 disabled:opacity-60"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
