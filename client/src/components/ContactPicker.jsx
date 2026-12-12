import { LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { listContacts } from '../api/contacts.js'
import { readApiError } from '../api/errors.js'
import { linkContacts } from '../api/outreach.js'
import { RELATIONSHIP_LABELS } from '../lib/contactOptions.js'

// The server accepts at most this many contacts in one request
const MAX_SELECTED = 100

const control =
  'rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-indigo-600'

// Lets the user tick contacts and add them to a campaign.
// onLinked receives the server's report and the names of the chosen people
export default function ContactPicker({ campaignId, onLinked, onCancel }) {
  const [searchText, setSearchText] = useState('')
  const [filters, setFilters] = useState({ search: '', page: 1 })
  const [list, setList] = useState({ key: '' }) // last answer from the server
  const [version, setVersion] = useState(0) // raise it to reload the list
  const [selected, setSelected] = useState(() => new Map()) // contact id -> full name
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')

  const key = JSON.stringify([filters, version])
  const loading = list.key !== key

  // Wait until typing pauses before searching
  useEffect(() => {
    const timer = setTimeout(() => {
      const search = searchText.trim()
      setFilters((current) => (current.search === search ? current : { search, page: 1 }))
    }, 300)

    return () => clearTimeout(timer)
  }, [searchText])

  // Archived contacts are never offered: they cannot be added to a campaign
  useEffect(() => {
    const controller = new AbortController() // cancels outdated requests

    listContacts({ ...filters, status: 'active', limit: 10 }, controller.signal)
      .then(({ contacts, pagination }) => setList({ key, contacts, pagination }))
      .catch((failure) => {
        if (!controller.signal.aborted) setList({ key, error: readApiError(failure).message })
      })

    return () => controller.abort()
  }, [filters, key])

  const { contacts = [], pagination } = list
  const selectable = contacts.filter((contact) => !contact.doNotContact)
  const full = selected.size >= MAX_SELECTED

  function toggle(contact) {
    setSelected((current) => {
      const next = new Map(current)
      if (next.has(contact.id)) next.delete(contact.id)
      else if (next.size < MAX_SELECTED) next.set(contact.id, contact.fullName)
      return next
    })
  }

  function selectPage() {
    setSelected((current) => {
      const next = new Map(current)
      for (const contact of selectable) {
        if (next.size < MAX_SELECTED) next.set(contact.id, contact.fullName)
      }
      return next
    })
  }

  async function handleAdd() {
    setAdding(true)
    setError('')
    try {
      const report = await linkContacts(campaignId, [...selected.keys()])
      onLinked(report, selected)
    } catch (failure) {
      setError(readApiError(failure).message)
      setAdding(false)
    }
  }

  return (
    <section className="mt-5 rounded-lg border border-slate-200 bg-white p-4" aria-label="Add people">
      <h3 className="font-semibold">Choose people to add</h3>
      <p className="mt-1 text-sm text-slate-600">
        Only active contacts are shown. People on your Do Not Contact list cannot be chosen.
      </p>

      <input
        type="search"
        aria-label="Search contacts"
        placeholder="Search name, email or company"
        value={searchText}
        maxLength={100}
        onChange={(event) => setSearchText(event.target.value)}
        className={`${control} mt-3 w-full`}
      />

      {list.error && !loading ? (
        <div role="alert" className="mt-4 text-sm">
          <p className="text-red-700">{list.error}</p>
          <button
            type="button"
            onClick={() => setVersion((count) => count + 1)}
            className="mt-1 text-indigo-600 underline"
          >
            Try again
          </button>
        </div>
      ) : !pagination ? (
        <p className="mt-4 text-sm text-slate-500" role="status">Loading contacts…</p>
      ) : contacts.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">
          {filters.search ? 'No contacts match this search.' : 'You have no active contacts yet.'}
        </p>
      ) : (
        <div className={loading ? 'opacity-60' : undefined} aria-busy={loading}>
          <ul className="mt-3 divide-y divide-slate-100 rounded-md border border-slate-200">
            {contacts.map((contact) => {
              const blocked = contact.doNotContact
              return (
                <li key={contact.id}>
                  <label
                    className={`flex items-start gap-3 p-3 text-sm ${blocked ? 'opacity-60' : 'cursor-pointer hover:bg-slate-50'}`}
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(contact.id)}
                      disabled={blocked || (full && !selected.has(contact.id))}
                      onChange={() => toggle(contact)}
                      className="mt-1 size-4"
                    />
                    <span className="min-w-0 flex-1 wrap-break-words">
                      <span className="font-medium">{contact.fullName}</span>
                      <span className="ml-2 rounded-full bg-indigo-50 px-2 py-0.5 text-xs text-indigo-700">
                        {RELATIONSHIP_LABELS[contact.relationshipType]}
                      </span>
                      {blocked && (
                        <span className="ml-1 rounded-full bg-red-50 px-2 py-0.5 text-xs text-red-700">
                          Do Not Contact
                        </span>
                      )}
                      <span className="block text-slate-600">{contact.email}</span>
                      {(contact.jobTitle || contact.company) && (
                        <span className="block text-slate-500">
                          {[contact.jobTitle, contact.company].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
            <button
              type="button"
              onClick={selectPage}
              disabled={selectable.length === 0 || full}
              className="text-indigo-600 underline disabled:opacity-50 disabled:no-underline"
            >
              Select everyone on this page
            </button>
            {pagination.totalPages > 1 && (
              <div className="flex items-center gap-2">
                <span className="text-slate-500">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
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

      {full && (
        <p className="mt-3 text-sm text-amber-700">
          You can add up to {MAX_SELECTED} people at a time. Add these, then choose more.
        </p>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleAdd}
          disabled={selected.size === 0 || adding}
          className="flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {adding && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
          Add {selected.size} {selected.size === 1 ? 'person' : 'people'} to the campaign
        </button>
        {selected.size > 0 && !adding && (
          <button
            type="button"
            onClick={() => setSelected(new Map())}
            className="text-sm text-slate-600 underline"
          >
            Clear selection
          </button>
        )}
        <button
          type="button"
          onClick={onCancel}
          disabled={adding}
          className="rounded-md px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
        >
          Cancel
        </button>
      </div>
    </section>
  )
}