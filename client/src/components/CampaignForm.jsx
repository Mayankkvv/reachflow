import { LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createCampaign, updateCampaign } from '../api/campaigns.js'
import { readApiError } from '../api/errors.js'
import { listResumes } from '../api/resumes.js'
import { CAMPAIGN_STATUS_LABELS, toCampaignForm } from '../lib/campaignOptions.js'
import FormField from './FormField.jsx'
import FormSection from './FormSection.jsx'

// campaign is null when creating a new one
export default function CampaignForm({ campaign, onSaved, onCancel }) {
  const [form, setForm] = useState(() => toCampaignForm(campaign))
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null) // { message, fields }
  const [resumes, setResumes] = useState({ status: 'loading' }) // loading, ready or failed
  const [attempt, setAttempt] = useState(0) // raise it to load the resumes again

  // The resume list is needed before saving: saving replaces the whole campaign,
  // so saving without it could wipe the chosen resume
  useEffect(() => {
    const controller = new AbortController() // cancels the request if the form closes

    listResumes(controller.signal)
      .then((list) => setResumes({ status: 'ready', list }))
      .catch((failure) => {
        if (!controller.signal.aborted) {
          setResumes({ status: 'failed', message: readApiError(failure).message })
        }
      })

    return () => controller.abort()
  }, [attempt])

  // Warn before closing or reloading the tab with unsaved changes
  useEffect(() => {
    if (!dirty) return
    const warn = (event) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function handleChange(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
    setDirty(true)
  }

  function handleCancel() {
    if (!dirty || window.confirm('Discard your changes?')) onCancel()
  }

  function retryResumes() {
    setResumes({ status: 'loading' })
    setAttempt((count) => count + 1)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError(null)

    try {
      if (campaign) await updateCampaign(campaign.id, form)
      else await createCampaign(form)
      onSaved(campaign ? 'Campaign saved' : 'Campaign created')
    } catch (failure) {
      setError(readApiError(failure))
      setSaving(false)
    }
  }

  const field = (name, label, props) => (
    <FormField
      name={name}
      label={label}
      value={form[name]}
      onChange={handleChange}
      error={error?.fields[name]}
      {...props}
    />
  )

  const ready = resumes.status === 'ready'
  const noResumes = ready && resumes.list.length === 0

  return (
    <form onSubmit={handleSubmit}>
      <fieldset disabled={saving} className="min-w-0">
        <FormSection title={campaign ? 'Edit campaign' : 'New campaign'}>
          {field('name', 'Campaign name', {
            required: true,
            maxLength: 100,
            placeholder: 'Backend intern at Acme',
          })}
          {field('company', 'Company', { required: true, maxLength: 120 })}
          {field('roleTitle', 'Role', { required: true, maxLength: 120 })}
          {field('jobId', 'Job ID', { maxLength: 60, hint: 'The company’s own reference, if it has one.' })}
          {field('jobUrl', 'Job post link', { type: 'url', placeholder: 'https://' })}
          {field('location', 'Location', { maxLength: 120 })}
          {field('jobDescription', 'Job description', {
            as: 'textarea',
            rows: 8,
            maxLength: 10000,
            hint: 'Paste the text of the job post. It helps write a relevant email later.',
          })}

          {field('resumeId', 'Resume', {
            as: 'select',
            disabled: !ready,
            children: (
              <>
                <option value="">No resume yet</option>
                {ready &&
                  resumes.list.map((resume) => (
                    <option key={resume.id} value={resume.id}>{resume.fileName}</option>
                  ))}
              </>
            ),
            hint: noResumes
              ? 'You have no resumes yet. Upload one on the Resumes page to attach it.'
              : 'The resume that will be attached to emails in this campaign.',
          })}
          {resumes.status === 'loading' && (
            <p className="text-sm text-slate-500" role="status">Loading your resumes…</p>
          )}
          {resumes.status === 'failed' && (
            <div role="alert" className="text-sm text-red-700">
              <p>Could not load your resumes. {resumes.message}</p>
              <button type="button" onClick={retryResumes} className="mt-1 text-indigo-600 underline">
                Try again
              </button>
            </div>
          )}

          {field('notes', 'Notes', { as: 'textarea', rows: 3, maxLength: 2000 })}
          {field('status', 'Status', {
            as: 'select',
            children: Object.entries(CAMPAIGN_STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            )),
            hint: 'Pause a campaign to stop working on it without deleting it.',
          })}
        </FormSection>

        {error && (
          <p role="alert" className="mt-3 text-sm text-red-700">{error.message}</p>
        )}

        <div className="mt-4 flex gap-3">
          <button
            type="submit"
            disabled={!ready}
            className="flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {saving && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
            Save campaign
          </button>
          <button
            type="button"
            onClick={handleCancel}
            className="rounded-md px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
          >
            Cancel
          </button>
        </div>
      </fieldset>
    </form>
  )
}