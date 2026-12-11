import { LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { readApiError } from '../api/errors.js'
import { getProfile, saveProfile } from '../api/profile.js'
import FormField from '../components/FormField.jsx'
import FormSection from '../components/FormSection.jsx'
import ListSection from '../components/ListSection.jsx'
import { useAuth } from '../hooks/useAuth.js'
import { emptyExperience, emptyProject, toForm, toPayload } from '../lib/profileForm.js'

const PROJECT_FIELDS = [
  { name: 'name', label: 'Project name', required: true },
  { name: 'description', label: 'Description', as: 'textarea', rows: 3 },
  {
    name: 'achievements',
    label: 'Achievements',
    as: 'textarea',
    rows: 3,
    hint: 'One per line, up to 6. Only what you can back up.',
  },
  { name: 'url', label: 'Project link', type: 'url', placeholder: 'https://' },
]

const EXPERIENCE_FIELDS = [
  { name: 'title', label: 'Job title', required: true },
  { name: 'organization', label: 'Organization', required: true },
  {
    name: 'type',
    label: 'Type',
    as: 'select',
    children: ['internship', 'full-time', 'part-time', 'freelance', 'other'].map((type) => (
      <option key={type} value={type}>{type}</option>
    )),
  },
  { name: 'startDate', label: 'Start month', type: 'month', placeholder: 'YYYY-MM' },
  {
    name: 'endDate',
    label: 'End month',
    type: 'month',
    placeholder: 'YYYY-MM',
    hint: 'Leave empty if you are still there.',
  },
  { name: 'description', label: 'What you did', as: 'textarea', rows: 3 },
]

const LINK_FIELDS = [
  { key: 'github', label: 'GitHub' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'portfolio', label: 'Portfolio website' },
]

export default function ProfilePage() {
  const { user } = useAuth()
  const [form, setForm] = useState(null) // null until loaded
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState(null) // outcome of the last save

  useEffect(() => {
    const controller = new AbortController()

    getProfile(controller.signal)
      .then((profile) => setForm(toForm(profile, user.name)))
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(readApiError(error).message)
      })

    return () => controller.abort()
  }, [attempt, user.name])

  // Warn before closing or reloading the tab with unsaved changes
  useEffect(() => {
    if (!dirty) return
    const warn = (event) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function edit(update) {
    setForm(update)
    setDirty(true)
  }

  function handleChange(event) {
    const { name, value } = event.target
    edit((current) => ({ ...current, [name]: value }))
  }

  function changeLink(key, value) {
    edit((current) => ({ ...current, links: { ...current.links, [key]: value } }))
  }

  // The same add, change and remove logic for projects and experience
  function listHandlers(list, createItem) {
    return {
      onChange: (index, field, value) =>
        edit((current) => ({
          ...current,
          [list]: current[list].map((item, i) => (i === index ? { ...item, [field]: value } : item)),
        })),
      onAdd: () => {
        setResult(null)
        edit((current) => ({ ...current, [list]: [...current[list], createItem()] }))
      },
      onRemove: (index) => {
        setResult(null) // error positions would no longer match
        edit((current) => ({ ...current, [list]: current[list].filter((_, i) => i !== index) }))
      },
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setResult(null)

    try {
      const saved = await saveProfile(toPayload(form))
      setForm(toForm(saved, user.name))
      setDirty(false)
      setResult({ ok: true, message: 'Profile saved' })
    } catch (error) {
      setResult({ ok: false, ...readApiError(error) })
    } finally {
      setSaving(false)
    }
  }

  const errors = result?.fields ?? {}
  function errorFor(path) {
    const key = Object.keys(errors).find((k) => k === path || k.startsWith(`${path}.`))
    return errors[key]
  }

  // Never show an empty form after a failed load: saving it would erase the profile
  if (loadError) {
    return (
      <div role="alert">
        <p>{loadError}</p>
        <button
          type="button"
          onClick={() => {
            setLoadError('')
            setAttempt((count) => count + 1)
          }}
          className="mt-3 text-indigo-600 underline"
        >
          Try again
        </button>
      </div>
    )
  }

  if (!form) return <p className="text-slate-500" role="status">Loading profile…</p>

  const field = (name, label, props) => (
    <FormField
      name={name}
      label={label}
      value={form[name]}
      onChange={handleChange}
      error={errorFor(name)}
      {...props}
    />
  )

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">Master profile</h1>
      <p className="mt-1 text-slate-600">
        AI drafts will use only the facts written here, so keep them accurate.
      </p>

      <form onSubmit={handleSubmit} className="mt-6">
        {/* fieldset disables every input while saving */}
        <fieldset disabled={saving} className="min-w-0 space-y-5">
          <FormSection title="About you">
            {field('fullName', 'Full name', { required: true })}
            {field('college', 'College')}
            {field('degree', 'Degree')}
            {field('graduationYear', 'Graduation year', { type: 'number', min: 1950, max: 2100 })}
            {field('introduction', 'Professional introduction', { as: 'textarea', rows: 4 })}
            {field('skills', 'Technical skills', { hint: 'Separate with commas.' })}
          </FormSection>

          <ListSection
            title="Projects"
            itemLabel="project"
            path="projects"
            items={form.projects}
            fields={PROJECT_FIELDS}
            max={10}
            errorFor={errorFor}
            {...listHandlers('projects', emptyProject)}
          />

          <ListSection
            title="Work and internships"
            itemLabel="experience"
            path="experience"
            items={form.experience}
            fields={EXPERIENCE_FIELDS}
            max={10}
            errorFor={errorFor}
            {...listHandlers('experience', emptyExperience)}
          />

          <FormSection title="Links">
            {LINK_FIELDS.map(({ key, label }) => (
              <FormField
                key={key}
                name={`links.${key}`}
                label={label}
                type="url"
                placeholder="https://"
                value={form.links[key]}
                onChange={(event) => changeLink(key, event.target.value)}
                error={errorFor(`links.${key}`)}
              />
            ))}
          </FormSection>
        </fieldset>

        <div className="sticky bottom-0 mt-5 border-t border-slate-200 bg-slate-50 py-3">
          {result && (
            <div
              role={result.ok ? 'status' : 'alert'}
              className={`mb-2 text-sm ${result.ok ? 'text-emerald-700' : 'text-red-700'}`}
            >
              <p>{result.message}</p>
              {Object.entries(errors).map(([path, message]) => (
                <p key={path}>{path}: {message}</p>
              ))}
            </div>
          )}
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
              Save profile
            </button>
            {dirty && <span className="text-sm text-amber-700">Unsaved changes</span>}
          </div>
        </div>
      </form>
    </div>
  )
}