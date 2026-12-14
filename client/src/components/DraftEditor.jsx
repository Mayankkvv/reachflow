import { useState } from 'react'
import { BODY_MAX, SUBJECT_MAX } from '../lib/draftOptions.js'
import FormField from './FormField.jsx'

// Edit the subject and text. Saving makes a NEW version: the old one is kept
export default function DraftEditor({ draft, saving, serverErrors, onSave, onCancel }) {
  const [form, setForm] = useState({ subject: draft.subject, body: draft.body })
  const [errors, setErrors] = useState({})

  const unchanged = form.subject.trim() === draft.subject && form.body.trim() === draft.body
  const shown = { ...errors, ...serverErrors }

  function handleChange(event) {
    const { name, value } = event.target
    setForm((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: undefined }))
  }

  function handleSubmit(event) {
    event.preventDefault()

    const found = {}
    const subject = form.subject.trim()
    const body = form.body.trim()
    if (!subject) found.subject = 'Subject is required'
    else if (subject.length > SUBJECT_MAX) found.subject = `Subject must be at most ${SUBJECT_MAX} characters`
    if (!body) found.body = 'Email text is required'
    else if (body.length > BODY_MAX) found.body = `Email text must be at most ${BODY_MAX} characters`

    setErrors(found)
    if (Object.keys(found).length === 0) onSave({ subject, body })
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label="Edit draft"
      className="space-y-4 rounded-lg border border-indigo-200 bg-white p-5"
    >
      <p className="text-sm text-slate-600">
        Your changes are saved as a new version. Version {draft.version} stays in the history.
      </p>
      <FormField
        label="Subject"
        name="subject"
        value={form.subject}
        onChange={handleChange}
        error={shown.subject}
        hint={`${form.subject.length}/${SUBJECT_MAX}`}
      />
      <FormField
        label="Email text"
        name="body"
        as="textarea"
        rows={12}
        value={form.body}
        onChange={handleChange}
        error={shown.body}
        hint={`${form.body.length}/${BODY_MAX}`}
      />
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={saving || unchanged}
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {saving ? 'Saving…' : 'Save as new version'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="rounded-md border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-60"
        >
          Cancel
        </button>
      </div>
      {unchanged && <p className="text-sm text-slate-500">Change something to save a new version.</p>}
    </form>
  )
}