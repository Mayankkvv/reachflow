import { LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { createContact, updateContact } from '../api/contacts.js'
import { readApiError } from '../api/errors.js'
import { RELATIONSHIP_LABELS, STATUS_LABELS, toContactForm } from '../lib/contactOptions.js'
import FormField from './FormField.jsx'
import FormSection from './FormSection.jsx'

const toOptions = (labels) =>
  Object.entries(labels).map(([value, label]) => (
    <option key={value} value={value}>{label}</option>
  ))

// contact is null when adding a new one
export default function ContactForm({ contact, onSaved, onCancel }) {
  const [form, setForm] = useState(() => toContactForm(contact))
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null) // { message, fields }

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

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setError(null)

    try {
      if (contact) await updateContact(contact.id, form)
      else await createContact(form)
      onSaved(contact ? 'Contact saved' : 'Contact added')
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

  return (
    <form onSubmit={handleSubmit}>
      <fieldset disabled={saving} className="min-w-0">
        <FormSection title={contact ? 'Edit contact' : 'Add contact'}>
          {field('fullName', 'Full name', { required: true, maxLength: 80 })}
          {field('email', 'Email', { type: 'email', required: true, maxLength: 254 })}
          {field('company', 'Company', { maxLength: 120 })}
          {field('jobTitle', 'Job title', { maxLength: 120 })}
          {field('relationshipType', 'Relationship', {
            as: 'select',
            children: toOptions(RELATIONSHIP_LABELS),
          })}
          {field('linkedinUrl', 'LinkedIn link', { type: 'url', placeholder: 'https://' })}
          {field('notes', 'Notes', {
            as: 'textarea',
            rows: 4,
            maxLength: 2000,
            hint: 'How do you know this person? Write only what is true.',
          })}
          {field('status', 'Status', { as: 'select', children: toOptions(STATUS_LABELS) })}
        </FormSection>

        {error && (
          <p role="alert" className="mt-3 text-sm text-red-700">{error.message}</p>
        )}

        <div className="mt-4 flex gap-3">
          <button
            type="submit"
            className="flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {saving && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
            Save contact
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