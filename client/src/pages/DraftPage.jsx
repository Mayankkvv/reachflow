import { ArrowLeft, CheckCheck, Pencil, Sparkles, Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { getCampaign } from '../api/campaigns.js'
import { getDelivery } from '../api/delivery.js'
import { editDraft, generateDraft, listDrafts, setDraftStatus } from '../api/drafts.js'
import { readApiError } from '../api/errors.js'
import { getSchedule } from '../api/schedule.js'
import ApprovePanel from '../components/ApprovePanel.jsx'
import DeliveryPanel from '../components/DeliveryPanel.jsx'
import DraftEditor from '../components/DraftEditor.jsx'
import DraftVersions from '../components/DraftVersions.jsx'
import DraftView from '../components/DraftView.jsx'
import RepliesPanel from '../components/RepliesPanel.jsx'
import SchedulePanel from '../components/SchedulePanel.jsx'
import SendPanel from '../components/SendPanel.jsx'
import { OUTREACH_STAGE_LABELS } from '../lib/campaignOptions.js'
import { RELATIONSHIP_LABELS } from '../lib/contactOptions.js'
import { collectIssues, formatTime, hasPlaceholderWarning } from '../lib/draftOptions.js'

const button =
  'inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60'
const primary = `${button} bg-indigo-600 text-white hover:bg-indigo-700`
const secondary = `${button} border border-slate-300 bg-white hover:bg-slate-50`

// The server sends the warnings it found as a list of { field: 'warnings', message }
function readWarnings(error) {
  return (error.response?.data?.errors ?? [])
    .filter((item) => item.field === 'warnings')
    .map((item) => item.message)
}

function BackLink({ id }) {
  return (
    <Link to={`/campaigns/${id}`} className="inline-flex items-center gap-1 text-sm text-indigo-600 hover:underline">
      <ArrowLeft className="size-4" aria-hidden="true" />
      Back to the campaign
    </Link>
  )
}

// Review one person's draft: read it, edit it, approve it, and send it (only after approval
// and a separate confirmation)
export default function DraftPage() {
  const { id, outreachId } = useParams() // both come from the address
  const [attempt, setAttempt] = useState(0) // raise it to load again
  const [result, setResult] = useState({ key: '' }) // last answer from the server
  const [mode, setMode] = useState('view') // "view", "edit" or "approve"
  const [busy, setBusy] = useState('') // "", "generate", "save" or "status"
  const [notice, setNotice] = useState(null) // { ok, text }
  const [fieldErrors, setFieldErrors] = useState({})
  const [approveIssues, setApproveIssues] = useState([])

  const key = `${id}:${outreachId}:${attempt}`
  // Keep showing the old page while a reload runs, but never another person's page
  const data = result.key.startsWith(`${id}:${outreachId}:`) ? result : null

  useEffect(() => {
    const controller = new AbortController() // cancels the requests if the page closes

    // What happened to the email is asked first: it also repairs a person whose email went out
    // but whose draft was not marked sent, so the drafts below already show the repaired state
    // The schedule is asked next: it repairs a draft left frozen by a schedule that ended
    Promise.all([getDelivery(id, outreachId, controller.signal), getSchedule(id, outreachId, controller.signal)])
      .then(([delivery, schedule]) =>
        Promise.all([getCampaign(id, controller.signal), listDrafts(id, outreachId, controller.signal)]).then(
          ([campaign, { person, drafts }]) => setResult({ key, campaign, person, drafts, delivery, schedule }),
        ),
      )
      .catch((error) => {
        if (controller.signal.aborted) return
        setResult({
          key,
          missing: error.response?.status === 404,
          error: readApiError(error).message,
        })
      })

    return () => controller.abort()
  }, [id, outreachId, key])

  const reload = () => setAttempt((count) => count + 1)

  if (!data) return <p className="text-slate-500" role="status">Loading draft…</p>

  if (data.missing) {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-bold">Not found</h1>
        <p className="mt-1 text-slate-600">This person or campaign may have been deleted.</p>
        <div className="mt-4"><BackLink id={id} /></div>
      </div>
    )
  }

  if (data.error) {
    return (
      <div role="alert" className="mx-auto max-w-3xl">
        <p>{data.error}</p>
        <button type="button" onClick={reload} className="mt-2 text-indigo-600 underline">
          Try again
        </button>
      </div>
    )
  }

  const { campaign, person, drafts, delivery, schedule } = data
  const contact = person.contact
  const newest = drafts[0]
  const stage = person.stage
  const active = campaign.status === 'active'
  // An email that was sent, is being sent, or could not be confirmed: the draft is frozen.
  // Only a clear refusal (failed) leaves it open for another try
  const locked = Boolean(delivery) && delivery.status !== 'failed'

  // Why the AI cannot write or approve for this person, if it cannot
  const blocked = !contact
    ? 'This contact was deleted.'
    : contact.doNotContact
      ? 'This person is on your Do Not Contact list. ReachFlow will not write or approve drafts for them.'
      : contact.status !== 'active'
        ? 'This contact is archived. Make the contact active again to write or approve drafts.'
        : ''

  // A new schedule can be made only for an approved draft that nothing has frozen
  const canSchedule =
    newest?.status === 'approved' && mode === 'view' && active && !blocked && !locked && stage === 'approved'
  // A schedule that sent or could not be confirmed is shown by the sent banner or the Sent-folder panel
  const scheduleSettled = schedule?.status === 'done' && ['sent', 'unknown'].includes(schedule.outcome)
  const showSchedule = Boolean(newest) && !scheduleSettled && (canSchedule || ['scheduled', 'running'].includes(schedule?.status) || (Boolean(schedule) && !locked))

  const canGenerate = active && ['new', 'drafted'].includes(stage) && !blocked && !locked
  const canEdit = active && ['drafted', 'approved'].includes(stage) && Boolean(newest) && Boolean(contact) && !locked
  const placeholder = newest ? hasPlaceholderWarning(newest) : false
  const sentAt = newest?.history.findLast((entry) => entry.status === 'sent')?.at

  // Runs one request, then shows the result and reloads the page
  async function run(kind, action, successText) {
    setBusy(kind)
    setNotice(null)
    try {
      await action()
      setNotice({ ok: true, text: successText })
      setMode('view')
      setFieldErrors({})
      reload()
      return true
    } catch (error) {
      const { message, fields } = readApiError(error)
      setNotice({ ok: false, text: message })
      setFieldErrors(fields)
      return false
    } finally {
      setBusy('')
    }
  }

  function handleGenerate() {
    if (
      newest?.source === 'user' &&
      !window.confirm('The AI will write a new version. Your edited version stays in the history.\n\nContinue?')
    ) {
      return
    }
    run('generate', () => generateDraft(id, outreachId), 'A new draft was written. Read it carefully before approving.')
  }

  function handleEditStart() {
    if (
      newest.status === 'approved' &&
      !window.confirm('This draft is approved. Editing it cancels the approval.\n\nContinue?')
    ) {
      return
    }
    setNotice(null)
    setFieldErrors({})
    setMode('edit')
  }

  const handleSave = (values) =>
    run('save', () => editDraft(id, outreachId, newest.id, values), 'Saved as a new version. It is not approved yet.')

  const handleStartReview = () =>
    run('status', () => setDraftStatus(id, outreachId, newest.id, 'under-review'), 'The draft is now under review.')

  const handleWithdraw = () =>
    run('status', () => setDraftStatus(id, outreachId, newest.id, 'under-review'), 'Approval withdrawn. The draft is under review again.')

  // The user told us what they found in their Sent folder
  function handleResolved(text) {
    setNotice({ ok: true, text })
    reload()
  }

  // The send failed or was unclear. The page reloads (the panel may give way to the
  // "check your Sent folder" panel), so the message is kept here
  function handleSendFailed(text) {
    setNotice({ ok: false, text })
    reload()
  }

  // The schedule was created or cancelled. Reload to show the new state
  function handleScheduleChanged(text) {
    setNotice({ ok: true, text })
    reload()
  }

  // The email went out. Reload to show the Sent state
  function handleSent() {
    setNotice({ ok: true, text: 'Email sent.' })
    reload()
  }

  async function handleApprove(acknowledge) {
    setBusy('status')
    setNotice(null)
    try {
      await setDraftStatus(id, outreachId, newest.id, 'approved', acknowledge)
      setNotice({ ok: true, text: 'Approved. Nothing has been sent yet.' })
      setMode('view')
      reload()
    } catch (error) {
      setNotice({ ok: false, text: readApiError(error).message })
      // The server found warnings the page did not know about: show them in the panel
      const found = readWarnings(error)
      if (found.length > 0) setApproveIssues(found)
      else setMode('view')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <BackLink id={id} />
      <h1 className="mt-3 text-2xl font-bold break-words">{contact?.fullName ?? 'Deleted contact'}</h1>
      {contact && (
        <p className="mt-1 flex flex-wrap items-center gap-2 text-slate-600">
          {[contact.jobTitle, contact.company].filter(Boolean).join(' · ')}
          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700">
            {RELATIONSHIP_LABELS[contact.relationshipType]}
          </span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
            {OUTREACH_STAGE_LABELS[stage] ?? stage}
          </span>
          {contact.doNotContact && (
            <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-700">Do Not Contact</span>
          )}
        </p>
      )}
      <p className="text-sm text-slate-500">
        {campaign.roleTitle} at {campaign.company}
      </p>
      <p className="mt-3 rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-700">
        Approving does not send. Sending is a separate step that asks you to confirm each email.
      </p>

      {!active && (
        <p className="mt-3 text-sm text-amber-700">
          This campaign is {campaign.status}. Make it active to write or change drafts.
        </p>
      )}
      {blocked && <p className="mt-3 text-sm text-red-700">{blocked}</p>}
      {!blocked && active && !['new', 'drafted', 'approved'].includes(stage) && (
        <p className="mt-3 text-sm text-slate-600">
          This person is past the drafting stage, so the draft can only be read.
        </p>
      )}

      {notice && (
        <p
          role={notice.ok ? 'status' : 'alert'}
          className={`mt-4 text-sm ${notice.ok ? 'text-emerald-700' : 'text-red-700'}`}
        >
          {notice.text}
        </p>
      )}

      <section className="mt-6" aria-label="Current draft">
        {!newest ? (
          <div className="rounded-lg border border-dashed border-slate-300 bg-white p-6 text-center">
            <p className="text-slate-600">No draft yet for this person.</p>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={!canGenerate || busy !== ''}
              className={`${primary} mt-4`}
            >
              <Sparkles className="size-4" aria-hidden="true" />
              {busy === 'generate' ? 'Writing…' : 'Write a draft with AI'}
            </button>
            {busy === 'generate' && (
              <p role="status" className="mt-2 text-sm text-slate-500">
                This can take up to a minute.
              </p>
            )}
          </div>
        ) : (
          <>
            {mode === 'edit' ? (
              <DraftEditor
                draft={newest}
                saving={busy === 'save'}
                serverErrors={fieldErrors}
                onSave={handleSave}
                onCancel={() => setMode('view')}
              />
            ) : (
              <DraftView draft={newest} />
            )}

            {newest.status === 'approved' && newest.approval && !newest.approval.current && (
              <p role="alert" className="mt-3 text-sm text-amber-700">
                Something changed since you approved this: the contact&apos;s email, the resume, or the
                text. This approval no longer counts. Withdraw it and approve again.
              </p>
            )}

            {mode === 'approve' && (
              <div className="mt-4">
                <ApprovePanel
                  issues={approveIssues}
                  busy={busy === 'status'}
                  onConfirm={handleApprove}
                  onCancel={() => setMode('view')}
                />
              </div>
            )}

            {mode === 'view' && (
              <div className="mt-4 flex flex-wrap gap-3">
                {newest.status === 'drafted' && (
                  <button
                    type="button"
                    onClick={handleStartReview}
                    disabled={!active || busy !== ''}
                    className={primary}
                  >
                    Start review
                  </button>
                )}
                {newest.status === 'under-review' && (
                  <button
                    type="button"
                    onClick={() => {
                      setApproveIssues(collectIssues(newest))
                      setNotice(null)
                      setMode('approve')
                    }}
                    disabled={!active || Boolean(blocked) || placeholder || busy !== ''}
                    className={`${button} bg-emerald-600 text-white hover:bg-emerald-700`}
                  >
                    <CheckCheck className="size-4" aria-hidden="true" />
                    Approve
                  </button>
                )}
                {newest.status === 'approved' && !locked && (
                  <button
                    type="button"
                    onClick={handleWithdraw}
                    disabled={!active || busy !== ''}
                    className={secondary}
                  >
                    <Undo2 className="size-4" aria-hidden="true" />
                    Withdraw approval
                  </button>
                )}
                {canEdit && (
                  <button type="button" onClick={handleEditStart} disabled={busy !== ''} className={secondary}>
                    <Pencil className="size-4" aria-hidden="true" />
                    Edit
                  </button>
                )}
                {canGenerate && (
                  <button type="button" onClick={handleGenerate} disabled={busy !== ''} className={secondary}>
                    <Sparkles className="size-4" aria-hidden="true" />
                    {busy === 'generate' ? 'Writing…' : 'Write a new AI version'}
                  </button>
                )}
              </div>
            )}

            {mode === 'view' && newest.status === 'under-review' && placeholder && (
              <p className="mt-2 text-sm text-amber-700">
                The text still has placeholder text such as [Name]. Edit it before approving.
              </p>
            )}
            {busy === 'generate' && (
              <p role="status" className="mt-2 text-sm text-slate-500">
                The AI is writing. This can take up to a minute.
              </p>
            )}
          </>
        )}
      </section>

      {delivery?.needsCheck && (
        <DeliveryPanel
          key={`${delivery.status}:${delivery.at}`}
          delivery={delivery}
          campaignId={id}
          outreachId={outreachId}
          onResolved={handleResolved}
          onReload={reload}
        />
      )}

      {newest?.status === 'approved' && mode === 'view' && active && !blocked && !locked && stage === 'approved' && (
        <SendPanel
          key={newest.id}
          campaignId={id}
          outreachId={outreachId}
          draftId={newest.id}
          onSent={handleSent}
          onChanged={handleSendFailed}
        />
      )}

      {showSchedule && (
        <SchedulePanel
          key={`schedule:${newest.id}`} // not just the draft id: the Send panel above already uses that
          campaignId={id}
          outreachId={outreachId}
          draftId={newest.id}
          schedule={schedule}
          canSchedule={canSchedule}
          onChanged={handleScheduleChanged}
          onDone={reload}
        />
      )}

      {newest?.status === 'sent' && (
        <p role="status" className="mt-4 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          This email was sent
          {sentAt ? ` on ${formatTime(sentAt)}` : ''}. It cannot be sent again.
        </p>
      )}

      {newest?.status === 'sent' && <RepliesPanel campaignId={id} outreachId={outreachId} />}

      <DraftVersions drafts={drafts.slice(1)} />
    </div>
  )
}
