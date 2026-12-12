import { ArrowLeft, ExternalLink } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { getCampaign } from '../api/campaigns.js'
import { readApiError } from '../api/errors.js'
import CampaignPeople from '../components/CampaignPeople.jsx'
import { CAMPAIGN_STATUS_LABELS } from '../lib/campaignOptions.js'

const STATUS_STYLES = {
  active: 'bg-emerald-50 text-emerald-700',
  paused: 'bg-amber-50 text-amber-700',
  completed: 'bg-slate-100 text-slate-600',
}

const BackLink = () => (
  <Link to="/campaigns" className="inline-flex items-center gap-1 text-sm text-indigo-600 hover:underline">
    <ArrowLeft className="size-4" aria-hidden="true" />
    All campaigns
  </Link>
)

export default function CampaignPage() {
  const { id } = useParams() // the campaign ID from the address
  const [attempt, setAttempt] = useState(0) // raise it to load again
  const [result, setResult] = useState({ key: '' }) // last answer from the server

  const key = `${id}:${attempt}`
  const loading = result.key !== key

  useEffect(() => {
    const controller = new AbortController() // cancels the request if the page closes

    getCampaign(id, controller.signal)
      .then((campaign) => setResult({ key, campaign }))
      .catch((error) => {
        if (controller.signal.aborted) return
        setResult({
          key,
          missing: error.response?.status === 404,
          error: readApiError(error).message,
        })
      })

    return () => controller.abort()
  }, [id, key])

  if (loading) return <p className="text-slate-500" role="status">Loading campaign…</p>

  if (result.missing) {
    return (
      <div className="mx-auto max-w-3xl">
        <h1 className="text-2xl font-bold">Campaign not found</h1>
        <p className="mt-1 text-slate-600">It may have been deleted.</p>
        <div className="mt-4"><BackLink /></div>
      </div>
    )
  }

  if (result.error) {
    return (
      <div role="alert" className="mx-auto max-w-3xl">
        <p>{result.error}</p>
        <button
          type="button"
          onClick={() => setAttempt((count) => count + 1)}
          className="mt-2 text-indigo-600 underline"
        >
          Try again
        </button>
      </div>
    )
  }

  const { campaign } = result

  return (
    <div className="mx-auto max-w-3xl">
      <BackLink />
      <h1 className="mt-3 text-2xl font-bold wrap-break-words">
        {campaign.name}
        <span className={`ml-3 rounded-full px-2 py-0.5 align-middle text-xs ${STATUS_STYLES[campaign.status]}`}>
          {CAMPAIGN_STATUS_LABELS[campaign.status]}
        </span>
      </h1>
      <p className="mt-1 text-slate-600">
        {campaign.roleTitle} at {campaign.company}
      </p>
      {(campaign.jobId || campaign.location) && (
        <p className="text-sm text-slate-500">
          {[campaign.jobId && `Job ID ${campaign.jobId}`, campaign.location].filter(Boolean).join(' · ')}
        </p>
      )}
      <p className={`mt-1 text-sm ${campaign.resume ? 'text-slate-500' : 'text-amber-700'}`}>
        {campaign.resume ? `Resume: ${campaign.resume.fileName}` : 'No resume chosen yet. Edit the campaign to pick one.'}
      </p>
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

      <CampaignPeople campaign={campaign} />
    </div>
  )
}