import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { deleteCampaign, listCampaigns } from '../api/campaigns.js'
import { readApiError } from '../api/errors.js'
import CampaignForm from '../components/CampaignForm.jsx'
import { CAMPAIGN_STATUS_LABELS } from '../lib/campaignOptions.js'

const FIRST_VIEW = { status: '', page: 1 }

const STATUS_STYLES = {
  active: 'bg-emerald-50 text-emerald-700',
  paused: 'bg-amber-50 text-amber-700',
  completed: 'bg-slate-100 text-slate-600',
}

const control =
  'rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-indigo-600'

export default function CampaignsPage() {
  const [filters, setFilters] = useState(FIRST_VIEW)
  const [version, setVersion] = useState(0) // raise it to reload the list
  const [list, setList] = useState({ key: '' }) // last answer from the server
  const [editing, setEditing] = useState(undefined) // undefined: closed, null: new
  const [message, setMessage] = useState(null) // { ok, text }
  const [deletingId, setDeletingId] = useState('') // campaign being deleted

  const key = JSON.stringify([filters, version])
  const loading = list.key !== key

  // Load whenever the filter, the page or the version change
  useEffect(() => {
    const controller = new AbortController() // cancels outdated requests

    listCampaigns(filters, controller.signal)
      .then(({ campaigns, pagination }) => {
        // The last campaign of the last page was removed: go back one page
        if (campaigns.length === 0 && filters.page > 1) {
          setFilters((current) => ({ ...current, page: current.page - 1 }))
          return
        }
        setList({ key, campaigns, pagination })
      })
      .catch((error) => {
        if (!controller.signal.aborted) setList({ key, error: readApiError(error).message })
      })

    return () => controller.abort()
  }, [filters, key])

  const reload = () => setVersion((count) => count + 1)

  function changeStatus(event) {
    setFilters({ status: event.target.value, page: 1 })
  }

  function openForm(campaign) {
    setMessage(null)
    setEditing(campaign)
  }

  function handleSaved(text) {
    // A new campaign is listed first, so go to where it can be seen
    if (editing === null) setFilters(FIRST_VIEW)
    setEditing(undefined)
    setMessage({ ok: true, text })
    reload()
  }

  async function handleDelete(campaign) {
    const question = `Delete "${campaign.name}"?\n\nPeople linked to it are removed from the campaign. The contacts themselves are not deleted. This cannot be undone.`
    if (!window.confirm(question)) return

    setDeletingId(campaign.id)
    setMessage(null)
    try {
      await deleteCampaign(campaign.id)
      setMessage({ ok: true, text: 'Campaign deleted' })
      reload()
    } catch (error) {
      setMessage({ ok: false, text: readApiError(error).message })
    } finally {
      setDeletingId('')
    }
  }

  if (editing !== undefined) {
    return (
      <div className="mx-auto max-w-2xl">
        <CampaignForm
          campaign={editing}
          onSaved={handleSaved}
          onCancel={() => setEditing(undefined)}
        />
      </div>
    )
  }

  const { campaigns = [], pagination, error } = list

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Campaigns</h1>
        <button
          type="button"
          onClick={() => openForm(null)}
          className="flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Plus className="size-4" aria-hidden="true" />
          New campaign
        </button>
      </div>
      <p className="mt-1 text-slate-600">
        A campaign is one job you are reaching out about, with the resume you will attach.
        Open a campaign to choose the people to contact.
      </p>

      <div className="mt-5">
        <select
          aria-label="Filter by status"
          value={filters.status}
          onChange={changeStatus}
          className={control}
        >
          <option value="">All statuses</option>
          {Object.entries(CAMPAIGN_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>

      {message && (
        <p
          role={message.ok ? 'status' : 'alert'}
          className={`mt-3 text-sm ${message.ok ? 'text-emerald-700' : 'text-red-700'}`}
        >
          {message.text}
        </p>
      )}

      {error && !loading ? (
        <div role="alert" className="mt-6">
          <p>{error}</p>
          <button type="button" onClick={reload} className="mt-2 text-indigo-600 underline">
            Try again
          </button>
        </div>
      ) : !pagination ? (
        <p className="mt-6 text-slate-500" role="status">Loading campaigns…</p>
      ) : campaigns.length === 0 ? (
        <div className="mt-6 text-slate-500">
          <p>{filters.status ? 'No campaigns have this status.' : 'No campaigns yet.'}</p>
          {filters.status && (
            <button
              type="button"
              onClick={() => setFilters(FIRST_VIEW)}
              className="mt-2 text-indigo-600 underline"
            >
              Show all campaigns
            </button>
          )}
        </div>
      ) : (
        <div className={loading ? 'opacity-60' : undefined} aria-busy={loading}>
          <ul className="mt-5 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {campaigns.map((campaign) => (
              <li key={campaign.id} className="flex items-start gap-3 p-4">
                <div className="min-w-0 flex-1 wrap-break-words">
                  <p className="font-medium">
                    <Link to={`/campaigns/${campaign.id}`} className="hover:underline">
                      {campaign.name}
                    </Link>
                    <span
                      className={`ml-2 rounded-full px-2 py-0.5 text-xs ${STATUS_STYLES[campaign.status]}`}
                    >
                      {CAMPAIGN_STATUS_LABELS[campaign.status]}
                    </span>
                  </p>
                  <p className="text-sm text-slate-600">
                    {campaign.roleTitle} at {campaign.company}
                  </p>
                  {(campaign.jobId || campaign.location) && (
                    <p className="text-sm text-slate-500">
                      {[campaign.jobId && `Job ID ${campaign.jobId}`, campaign.location]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                  <p className={`mt-1 text-sm ${campaign.resume ? 'text-slate-500' : 'text-amber-700'}`}>
                    {campaign.resume ? `Resume: ${campaign.resume.fileName}` : 'No resume chosen yet'}
                  </p>
                  {campaign.notes && (
                    <p className="mt-1 line-clamp-2 text-sm text-slate-500">{campaign.notes}</p>
                  )}
                  {campaign.jobUrl && (
                    <a
                      href={campaign.jobUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-sm text-indigo-600 hover:underline"
                    >
                      Job post
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => openForm(campaign)}
                  aria-label={`Edit ${campaign.name}`}
                  className="rounded-md p-2 text-slate-600 hover:bg-slate-100"
                >
                  <Pencil className="size-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(campaign)}
                  disabled={deletingId === campaign.id}
                  aria-label={`Delete ${campaign.name}`}
                  className="rounded-md p-2 text-red-600 hover:bg-red-50 disabled:opacity-60"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex items-center justify-between gap-3 text-sm">
            <p className="text-slate-500">
              {pagination.total} {pagination.total === 1 ? 'campaign' : 'campaigns'} · page{' '}
              {pagination.page} of {pagination.totalPages}
            </p>
            {pagination.totalPages > 1 && (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={loading || filters.page <= 1}
                  onClick={() => setFilters((current) => ({ ...current, page: current.page - 1 }))}
                  className={`${control} disabled:opacity-50`}
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={loading || filters.page >= pagination.totalPages}
                  onClick={() => setFilters((current) => ({ ...current, page: current.page + 1 }))}
                  className={`${control} disabled:opacity-50`}
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}