import { LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { readApiError } from '../api/errors.js'
import FormField from './FormField.jsx'

const NO_ERROR = { message: '', fields: {} }

// Shared by the login and register pages
export default function AuthForm({ title, fields, submitLabel, onSubmit, footer }) {
  const [values, setValues] = useState(() =>
    Object.fromEntries(fields.map((field) => [field.name, ''])),
  )
  const [error, setError] = useState(NO_ERROR)
  const [submitting, setSubmitting] = useState(false)

  function handleChange(event) {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault() // stop the browser reloading the page
    setSubmitting(true)
    setError(NO_ERROR)

    try {
      await onSubmit(values)
      // On success the route guard moves us to another page
    } catch (failure) {
      setError(readApiError(failure))
      setSubmitting(false)
    }
  }

  return (
    <section className="mx-auto max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-xl font-semibold">{title}</h1>

      {error.message && (
        <p role="alert" className="mt-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {error.message}
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-4 space-y-4">
        {fields.map((field) => (
          <FormField
            key={field.name}
            {...field}
            value={values[field.name]}
            onChange={handleChange}
            error={error.fields[field.name]}
            required
          />
        ))}
        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {submitting && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
          {submitLabel}
        </button>
      </form>

      <p className="mt-4 text-sm text-slate-600">{footer}</p>
    </section>
  )
}