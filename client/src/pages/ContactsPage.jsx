import { Ban, ExternalLink, Pencil, Trash2, Undo2, UserPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { allowContact, deleteContact, listContacts, markDoNotContact } from '../api/contacts.js'
import { readApiError } from '../api/errors.js'
import ContactForm from '../components/ContactForm.jsx'
import { RELATIONSHIP_LABELS, STATUS_LABELS } from '../lib/contactOptions.js'

const FIRST_VIEW = { search: '', relationshipType: '', status: 'active', page: 1 }

const control =
  'rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-indigo-600'

export default function ContactsPage() {
  const [filters, setFilters] = useState(FIRST_VIEW)
  const [searchText, setSearchText] = useState('')
  const [version, setVersion] = useState(0) // raise it to reload the list
  const [list, setList] = useState({ key: '' }) // last answer from the server
  const [editing, setEditing] = useState(undefined) // undefined: closed, null: new
  const [message, setMessage] = useState(null) // { ok, text }
  const [actingId, setActingId] = useState('') // contact with an action in progress

  const key = JSON.stringify([filters, version])
  const loading = list.key !== key

  // Wait until typing pauses before searching
  useEffect(() => {
    const timer = setTimeout(() => {
      const search = searchText.trim()
      setFilters((current) =>
        current.search === search ? current : { ...current, search, page: 1 }
      )
    }, 300)

    return () => clearTimeout(timer)
  }, [searchText])

  // Load whenever the filters, the page or the version change
  useEffect(() => {
    const controller = new AbortController() // cancels outdated requests

    listContacts(filters, controller.signal)
      .then(({ contacts, pagination }) => {
        // The last contact of the last page was removed: go back one page
        if (contacts.length === 0 && filters.page > 1) {
          setFilters((current) => ({ ...current, page: current.page - 1 }))
          return
        }
        setList({ key, contacts, pagination })
      })
      .catch((error) => {
        if (!controller.signal.aborted) setList({ key, error: readApiError(error).message })
      })

    return () => controller.abort()
  }, [filters, key])

  const reload = () => setVersion((count) => count + 1)

  function changeFilter(event) {
    const { name, value } = event.target
    setFilters((current) => ({ ...current, [name]: value, page: 1 }))
  }

  function clearFilters() {
    setSearchText('')
    setFilters(FIRST_VIEW)
  }

  function openForm(contact) {
    setMessage(null)
    setEditing(contact)
  }

  function handleSaved(text) {
    // A new contact is listed first, so go to where it can be seen
    if (editing === null) clearFilters()
    setEditing(undefined)
    setMessage({ ok: true, text })
    reload()
  }

  // Runs one action on one contact, then shows what happened
  async function act(contact, action, successText) {
    setActingId(contact.id)
    setMessage(null)
    try {
      await action()
      setMessage({ ok: true, text: successText })
      reload()
    } catch (error) {
      setMessage({ ok: false, text: readApiError(error).message })
    } finally {
      setActingId('')
    }
  }

  function handleDelete(contact) {
    const warning = contact.doNotContact
      ? '\n\nThey stay on your Do Not Contact list, as a one-way fingerprint of the email, so they cannot be added again.'
      : ''
    if (!window.confirm(`Delete ${contact.fullName}? This cannot be undone.${warning}`)) return

    act(contact, () => deleteContact(contact.id), 'Contact deleted')
  }

  function handleBlock(contact) {
    const question = `Mark ${contact.fullName} as Do Not Contact?\n\nReachFlow will never import, add or email this address again, even if you delete the contact.`
    if (!window.confirm(question)) return

    act(contact, () => markDoNotContact(contact.id), 'Marked as Do Not Contact')
  }

  function handleAllow(contact) {
    if (!window.confirm(`Allow contact with ${contact.fullName} again?`)) return

    act(contact, () => allowContact(contact.id), 'Contact allowed again')
  }

  if (editing !== undefined) {
    return (
      <div className="mx-auto max-w-2xl">
        <ContactForm
          contact={editing}
          onSaved={handleSaved}
          onCancel={() => setEditing(undefined)}
        />
      </div>
    )
  }

  const { contacts = [], pagination, error } = list
  const filtered = filters.search || filters.relationshipType || filters.status !== 'active'

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Contacts</h1>
        <button
          type="button"
          onClick={() => openForm(null)}
          className="flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <UserPlus className="size-4" aria-hidden="true" />
          Add contact
        </button>
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        <input
          type="search"
          aria-label="Search contacts"
          placeholder="Search name, email or company"
          value={searchText}
          maxLength={100}
          onChange={(event) => setSearchText(event.target.value)}
          className={`${control} min-w-0 flex-1 basis-56`}
        />
        <select
          name="relationshipType"
          aria-label="Filter by relationship"
          value={filters.relationshipType}
          onChange={changeFilter}
          className={control}
        >
          <option value="">All relationships</option>
          {Object.entries(RELATIONSHIP_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <select
          name="status"
          aria-label="Filter by status"
          value={filters.status}
          onChange={changeFilter}
          className={control}
        >
          <option value="">All statuses</option>
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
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
        <p className="mt-6 text-slate-500" role="status">Loading contacts…</p>
      ) : contacts.length === 0 ? (
        <div className="mt-6 text-slate-500">
          <p>{filtered ? 'No contacts match these filters.' : 'No active contacts yet.'}</p>
          {filtered && (
            <button type="button" onClick={clearFilters} className="mt-2 text-indigo-600 underline">
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className={loading ? 'opacity-60' : undefined} aria-busy={loading}>
          <ul className="mt-5 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {contacts.map((contact) => (
              <li key={contact.id} className="flex items-start gap-3 p-4">
                <div className="min-w-0 flex-1 wrap-break-word">
                  <p className="font-medium">
                    {contact.fullName}
                    <span className="ml-2 rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700">
                      {RELATIONSHIP_LABELS[contact.relationshipType]}
                    </span>
                    {contact.doNotContact && (
                      <span className="ml-1 rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-700">
                        Do Not Contact
                      </span>
                    )}
                    {contact.status === 'archived' && (
                      <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                        Archived
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-slate-600">{contact.email}</p>
                  {(contact.jobTitle || contact.company) && (
                    <p className="text-sm text-slate-500">
                      {[contact.jobTitle, contact.company].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {contact.notes && (
                    <p className="mt-1 line-clamp-2 text-sm text-slate-500">{contact.notes}</p>
                  )}
                  {contact.linkedinUrl && (
                    <a
                      href={contact.linkedinUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-sm text-indigo-600 hover:underline"
                    >
                      LinkedIn
                      <ExternalLink className="size-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => openForm(contact)}
                  aria-label={`Edit ${contact.fullName}`}
                  className="rounded-md p-2 text-slate-600 hover:bg-slate-100"
                >
                  <Pencil className="size-4" aria-hidden="true" />
                </button>
                {contact.doNotContact ? (
                  <button
                    type="button"
                    onClick={() => handleAllow(contact)}
                    disabled={actingId === contact.id}
                    aria-label={`Allow contact with ${contact.fullName} again`}
                    className="rounded-md p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-60"
                  >
                    <Undo2 className="size-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleBlock(contact)}
                    disabled={actingId === contact.id}
                    aria-label={`Mark ${contact.fullName} as Do Not Contact`}
                    className="rounded-md p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-60"
                  >
                    <Ban className="size-4" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(contact)}
                  disabled={actingId === contact.id}
                  aria-label={`Delete ${contact.fullName}`}
                  className="rounded-md p-2 text-red-600 hover:bg-red-50 disabled:opacity-60"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex items-center justify-between gap-3 text-sm">
            <p className="text-slate-500">
              {pagination.total} {pagination.total === 1 ? 'contact' : 'contacts'} · page{' '}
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