import { CircleCheck, Mail, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { checkGmail, disconnectGmail, getGmailStatus, startGmailConnect } from '../api/gmail.js'
import { readApiError } from '../api/errors.js'
import { formatTime } from '../lib/draftOptions.js'

// What the server's short result codes mean for the person
const RESULTS = {
  connected: { ok: true, text: 'Gmail connected. Nothing has been sent.' },
  denied: { ok: false, text: 'You cancelled on Google. Gmail was not connected.' },
  state: { ok: false, text: 'The connection could not be confirmed (it must be started and finished in the same browser within 10 minutes). Please try again.' },
  scope: { ok: false, text: 'Gmail was not connected because the permission to send email was not ticked. Try again and leave it ticked.' },
  'no-refresh': { ok: false, text: 'Google did not give ReachFlow lasting access. Try again.' },
  failed: { ok: false, text: 'Google did not accept the connection. Try again.' },
  login: { ok: false, text: 'Your login had expired. Log in and connect Gmail again.' },
}

const button = 'rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60'
const primary = `${button} bg-indigo-600 text-white hover:bg-indigo-700`
const secondary = `${button} border border-slate-300 bg-white hover:bg-slate-50`

// Connect or disconnect the Gmail account that ReachFlow will send from
export default function GmailPage() {
  const [params, setParams] = useSearchParams()
  const [banner, setBanner] = useState(() => RESULTS[params.get('result')] ?? null)
  const [attempt, setAttempt] = useState(0) // raise it to load again
  const [result, setResult] = useState({ key: -1 }) // last answer from the server
  const [busy, setBusy] = useState('') // "", "connect", "check" or "disconnect"

  // The code in the address has been read: remove it so a refresh does not show it again
  useEffect(() => {
    if (params.has('result')) setParams({}, { replace: true })
  }, [params, setParams])

  useEffect(() => {
    const controller = new AbortController() // cancels the request if the page closes

    getGmailStatus(controller.signal)
      .then((status) => setResult({ key: attempt, ...status }))
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ key: attempt, error: readApiError(error).message })
      })

    return () => controller.abort()
  }, [attempt])

  const reload = () => setAttempt((count) => count + 1)

  async function handleConnect() {
    setBusy('connect')
    setBanner(null)
    try {
      window.location.assign(await startGmailConnect()) // leaves this page for Google
    } catch (error) {
      setBanner({ ok: false, text: readApiError(error).message })
      setBusy('')
    }
  }

  async function runAction(kind, action) {
    setBusy(kind)
    setBanner(null)
    try {
      setBanner({ ok: true, text: await action() })
    } catch (error) {
      setBanner({ ok: false, text: readApiError(error).message })
    } finally {
      setBusy('')
      reload() // the status may have changed, for example "needs reconnect"
    }
  }

  function handleDisconnect() {
    if (!window.confirm('Disconnect Gmail?\n\nReachFlow will not be able to send until you connect again.')) return
    runAction('disconnect', disconnectGmail)
  }

  const loaded = result.key === attempt
  const { configured, account, error } = result

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="flex items-center gap-2 text-2xl font-bold">
        <Mail className="size-6 text-indigo-600" aria-hidden="true" />
        Gmail
      </h1>
      <p className="mt-2 text-slate-600">
        Connect the Gmail account ReachFlow sends from. ReachFlow asks for permission to{' '}
        <strong>send</strong> email as you, and to see the labels and headers (sender, delivery notices) of email
        threads, never what a message says. Google treats that second permission as restricted because it covers
        the headers of your whole mailbox, but ReachFlow only looks up the threads of emails it sent. It never
        sends anything you have not approved.
      </p>

      {banner && (
        <p
          role={banner.ok ? 'status' : 'alert'}
          className={`mt-4 rounded-md px-3 py-2 text-sm ${banner.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}
        >
          {banner.text}
        </p>
      )}

      <section className="mt-6 rounded-lg border border-slate-200 bg-white p-5" aria-label="Gmail connection">
        {error ? (
          <div role="alert">
            <p>{error}</p>
            <button type="button" onClick={reload} className="mt-2 text-indigo-600 underline">
              Try again
            </button>
          </div>
        ) : result.key === -1 ? (
          <p className="text-slate-500" role="status">Loading…</p>
        ) : !configured ? (
          <div>
            <p className="flex items-center gap-2 font-medium text-amber-700">
              <TriangleAlert className="size-5" aria-hidden="true" />
              Gmail is not set up on this server
            </p>
            <p className="mt-2 text-sm text-slate-600">
              Add the Google settings to <code>server/.env</code> and restart the server. The steps are in
              the setup guide for this step.
            </p>
          </div>
        ) : !account ? (
          <div>
            <p className="text-slate-700">No Gmail account is connected.</p>
            <button type="button" onClick={handleConnect} disabled={busy !== ''} className={`${primary} mt-4`}>
              {busy === 'connect' ? 'Opening Google…' : 'Connect Gmail'}
            </button>
          </div>
        ) : (
          <div>
            <p className="flex flex-wrap items-center gap-2">
              {account.status === 'connected' ? (
                <CircleCheck className="size-5 text-emerald-600" aria-hidden="true" />
              ) : (
                <TriangleAlert className="size-5 text-amber-600" aria-hidden="true" />
              )}
              <span className="font-medium break-all">{account.email}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${account.status === 'connected' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}
              >
                {account.status === 'connected' ? 'Connected' : 'Needs reconnecting'}
              </span>
            </p>
            <p className="mt-2 text-sm text-slate-500">
              Connected {formatTime(account.connectedAt)}
              {account.lastCheckedAt ? ` · last checked ${formatTime(account.lastCheckedAt)}` : ''}
            </p>
            {account.status !== 'connected' && (
              <p className="mt-2 text-sm text-amber-700">
                Google ended ReachFlow&apos;s access (you removed it, the login expired, or your Google
                password changed). Connect again to send.
              </p>
            )}
            {account.status === 'connected' && !account.canSend && (
              <p className="mt-2 text-sm text-amber-700">
                The permission to send is missing. Connect again and leave it ticked.
              </p>
            )}

            {account.status === 'connected' && account.canSend && !account.canRead && (
              <p className="mt-2 text-sm text-amber-700">
                Sending works. To let ReachFlow check for replies, disconnect and connect Gmail again, and leave the
                permission to view email labels and headers ticked.
              </p>
            )}
            {account.status === 'connected' && account.canRead && (
              <p className="mt-2 text-sm text-slate-500">
                Reply checking is allowed. ReachFlow reads only the sender and labels of email threads it started,
                never what a message says.
              </p>
            )}

            <div className="mt-4 flex flex-wrap gap-3">
              {account.status === 'connected' && (
                <button
                  type="button"
                  onClick={() => runAction('check', checkGmail)}
                  disabled={busy !== ''}
                  className={secondary}
                >
                  {busy === 'check' ? 'Checking…' : 'Check connection'}
                </button>
              )}
              <button type="button" onClick={handleConnect} disabled={busy !== ''} className={secondary}>
                {busy === 'connect' ? 'Opening Google…' : account.status === 'connected' ? 'Connect another account' : 'Reconnect'}
              </button>
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={busy !== ''}
                className={`${button} border border-red-200 bg-white text-red-700 hover:bg-red-50`}
              >
                {busy === 'disconnect' ? 'Disconnecting…' : 'Disconnect'}
              </button>
            </div>
          </div>
        )}
      </section>

      {!loaded && !error && result.key !== -1 && <p className="sr-only" role="status">Updating…</p>}

      <details className="mt-6 text-sm text-slate-600">
        <summary className="cursor-pointer text-indigo-600">What will I see on Google&apos;s page?</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            Because this is your own app, Google may say it has not verified it. That is expected: choose
            Advanced, then continue.
          </li>
          <li>The permission asked for is &ldquo;Send email on your behalf&rdquo;, plus your email address.</li>
          <li>You can cancel access at any time here, or in your Google Account permissions.</li>
        </ul>
      </details>
    </div>
  )
}
