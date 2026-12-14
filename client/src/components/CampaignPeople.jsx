import { FileText, Trash2, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { readApiError } from '../api/errors.js'
import { listOutreach, unlinkContact } from '../api/outreach.js'
import { OUTREACH_STAGE_LABELS } from '../lib/campaignOptions.js'
import { RELATIONSHIP_LABELS } from '../lib/contactOptions.js'
import ContactPicker from './ContactPicker.jsx'

const control =
  'rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-indigo-600'

// The link to the draft page says what the person can do there
const DRAFT_LINK_LABELS = { new: 'Write draft', drafted: 'Review draft', approved: 'View draft' }

const SKIP_REASONS = {
  'not-found': 'could not be found',
  archived: 'is archived',
  'do-not-contact': 'is on your Do Not Contact list',
}

// Turns the server's report into sentences people can read
function describeReport({ added, alreadyLinked, skipped }, names) {
  const lines = [`${added} ${added === 1 ? 'person' : 'people'} added.`]
  if (alreadyLinked > 0) {
    lines.push(`${alreadyLinked} ${alreadyLinked === 1 ? 'was' : 'were'} already in the campaign.`)
  }
  for (const { contactId, reason } of skipped) {
    lines.push(`${names.get(contactId) ?? 'A contact'} ${SKIP_REASONS[reason] ?? 'was skipped'}, so was not added.`)
  }
  return lines
}

// The people in one campaign, and the way to add more
export default function CampaignPeople({ campaign }) {
  const [page, setPage] = useState(1)
  const [version, setVersion] = useState(0) // raise it to reload the list
  const [list, setList] = useState({ key: '' }) // last answer from the server
  const [picking, setPicking] = useState(false)
  const [report, setReport] = useState(null) // { ok, lines }
  const [removingId, setRemovingId] = useState('')

  const key = JSON.stringify([page, version])
  const loading = list.key !== key
  const completed = campaign.status === 'completed'

  useEffect(() => {
    const controller = new AbortController() // cancels outdated requests

    listOutreach(campaign.id, page, controller.signal)
      .then(({ outreach, pagination }) => {
        // The last person of the last page was removed: go back one page
        if (outreach.length === 0 && page > 1) {
          setPage((current) => current - 1)
          return
        }
        setList({ key, outreach, pagination })
      })
      .catch((error) => {
        if (!controller.signal.aborted) setList({ key, error: readApiError(error).message })
      })

    return () => controller.abort()
  }, [campaign.id, page, key])

  const reload = () => setVersion((count) => count + 1)

  function handleLinked(result, names) {
    setPicking(false)
    setPage(1)
    setReport({ ok: result.added > 0 || result.skipped.length === 0, lines: describeReport(result, names) })
    reload()
  }

  async function handleRemove(item) {
    const name = item.contact?.fullName ?? 'this person'
    if (!window.confirm(`Remove ${name} from this campaign?\n\nThe contact is not deleted.`)) return

    setRemovingId(item.id)
    setReport(null)
    try {
      await unlinkContact(campaign.id, item.id)
      setReport({ ok: true, lines: [`${name} removed from the campaign.`] })
      reload()
    } catch (error) {
      setReport({ ok: false, lines: [readApiError(error).message] })
    } finally {
      setRemovingId('')
    }
  }

  const { outreach = [], pagination, error } = list

  return (
    <section className="mt-8" aria-label="People in this campaign">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          People in this campaign{pagination ? ` (${pagination.total})` : ''}
        </h2>
        {!picking && (
          <button
            type="button"
            onClick={() => {
              setReport(null)
              setPicking(true)
            }}
            disabled={completed}
            className="flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <UserPlus className="size-4" aria-hidden="true" />
            Add people
          </button>
        )}
      </div>
      {completed && (
        <p className="mt-2 text-sm text-slate-500">
          This campaign is completed. Change its status to add people.
        </p>
      )}

      {picking && (
        <ContactPicker
          campaignId={campaign.id}
          onLinked={handleLinked}
          onCancel={() => setPicking(false)}
        />
      )}

      {report && (
        <div
          role={report.ok ? 'status' : 'alert'}
          className={`mt-3 space-y-1 text-sm ${report.ok ? 'text-emerald-700' : 'text-red-700'}`}
        >
          {report.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}

      {error && !loading ? (
        <div role="alert" className="mt-5">
          <p>{error}</p>
          <button type="button" onClick={reload} className="mt-2 text-indigo-600 underline">
            Try again
          </button>
        </div>
      ) : !pagination ? (
        <p className="mt-5 text-slate-500" role="status">Loading people…</p>
      ) : outreach.length === 0 ? (
        <p className="mt-5 text-slate-500">
          No one yet. Click “Add people” to choose from your contacts.
        </p>
      ) : (
        <div className={loading ? 'opacity-60' : undefined} aria-busy={loading}>
          <ul className="mt-5 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {outreach.map((item) => {
              const contact = item.contact
              return (
                <li key={item.id} className="flex items-start gap-3 p-4">
                  <div className="min-w-0 flex-1 wrap-break-words">
                    <p className="font-medium">
                      {contact?.fullName ?? 'Deleted contact'}
                      {contact && (
                        <span className="ml-2 rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700">
                          {RELATIONSHIP_LABELS[contact.relationshipType]}
                        </span>
                      )}
                      <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                        {OUTREACH_STAGE_LABELS[item.stage] ?? item.stage}
                      </span>
                      {contact?.doNotContact && (
                        <span className="ml-1 rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-700">
                          Do Not Contact
                        </span>
                      )}
                    </p>
                    {contact && <p className="text-sm text-slate-600">{contact.email}</p>}
                    {(contact?.jobTitle || contact?.company) && (
                      <p className="text-sm text-slate-500">
                        {[contact.jobTitle, contact.company].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {contact?.doNotContact && (
                      <p className="mt-1 text-sm text-red-700">
                        ReachFlow will never email this person. You can remove them from the campaign.
                      </p>
                    )}
                  </div>
                  {contact && (
                    <Link
                      to={`/campaigns/${campaign.id}/people/${item.id}`}
                      aria-label={`${DRAFT_LINK_LABELS[item.stage] ?? 'Open draft'} for ${contact.fullName}`}
                      className="flex items-center gap-1 rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50"
                    >
                      <FileText className="size-4" aria-hidden="true" />
                      {DRAFT_LINK_LABELS[item.stage] ?? 'Open'}
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemove(item)}
                    disabled={removingId === item.id || item.stage !== 'new'}
                    aria-label={`Remove ${contact?.fullName ?? 'this person'} from the campaign`}
                    title={item.stage === 'new' ? undefined : 'Already has activity, so it cannot be removed'}
                    className="rounded-md p-2 text-red-600 hover:bg-red-50 disabled:opacity-40"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>

          {pagination.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between gap-3 text-sm">
              <p className="text-slate-500">
                Page {pagination.page} of {pagination.totalPages}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={loading || page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                  className={`${control} disabled:opacity-50`}
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={loading || page >= pagination.totalPages}
                  onClick={() => setPage((current) => current + 1)}
                  className={`${control} disabled:opacity-50`}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}