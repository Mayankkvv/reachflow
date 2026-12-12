import { Download, LoaderCircle, Upload } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { importContacts } from '../api/contacts.js'
import { readApiError } from '../api/errors.js'
import { RELATIONSHIP_LABELS } from '../lib/contactOptions.js'

// Must match the limit on the server, which does the real checking
const MAX_BYTES = 1024 * 1024
const MAX_PROBLEMS_SHOWN = 50

const TEMPLATE = 'name,email,company,job title,relationship,linkedin,notes\r\n'
const TEMPLATE_URL = `data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`

// Skipped rows of both kinds, in the order they appear in the file
function listProblems({ invalid, duplicates, blocked }) {
  return [
    ...invalid.map((item) => ({ row: item.row, text: item.errors.join('; ') })),
    ...duplicates.map((item) => ({ row: item.row, text: `${item.email}: ${item.reason}` })),
    ...blocked.map((item) => ({ row: item.row, text: `${item.email}: On your Do Not Contact list` })),
  ].sort((a, b) => a.row - b.row)
}

export default function ImportContactsPage() {
  const [file, setFile] = useState(null)
  const [report, setReport] = useState(null) // the preview, then the result
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Sends the file and stores the answer
  async function send(chosen, dryRun) {
    setBusy(true)
    setError('')
    try {
      setReport(await importContacts(chosen, dryRun))
    } catch (failure) {
      setError(readApiError(failure).message)
    } finally {
      setBusy(false)
    }
  }

  async function handleFile(event) {
    const input = event.target
    const chosen = input.files[0]
    if (!chosen) return

    setFile(null)
    setReport(null)
    setError('')

    if (chosen.size > MAX_BYTES) {
      setError('The file must be 1 MB or smaller')
      input.value = ''
      return
    }

    try {
      // Keep a copy in memory, so "Import" sends exactly what was previewed,
      // even if the file on disk is edited afterwards
      const copy = new File([await chosen.arrayBuffer()], chosen.name, { type: 'text/csv' })
      setFile(copy)
      await send(copy, true)
    } catch {
      setError('Could not read the file. Close it in Excel and try again')
    } finally {
      input.value = '' // lets the same file be chosen again
    }
  }

  const imported = report && !report.dryRun
  const problems = report ? listProblems(report) : []

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold">Import contacts</h1>
      <p className="mt-1 text-slate-600">
        You will see a preview first. Contacts you already have are never changed. Only import
        people you have a real reason to contact.
      </p>
      <a
        href={TEMPLATE_URL}
        download="reachflow-contacts-template.csv"
        className="mt-2 inline-flex items-center gap-1 text-sm text-indigo-600 hover:underline"
      >
        <Download className="size-4" aria-hidden="true" />
        Download an empty template
      </a>

      <div className="mt-5 rounded-lg border border-dashed border-slate-300 bg-white p-5">
        <label htmlFor="csv-file" className="flex items-center gap-2 text-sm font-medium">
          {busy ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="size-4" aria-hidden="true" />
          )}
          Choose a CSV file
        </label>
        <input
          id="csv-file"
          type="file"
          accept=".csv,text/csv"
          onChange={handleFile}
          disabled={busy}
          className="mt-3 block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-indigo-600 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white disabled:opacity-60"
        />
        <p className="mt-2 text-sm text-slate-500">
          Needs “name” and “email” columns. Up to 500 contacts and 1 MB.
        </p>
      </div>

      {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}

      {report && (
        <section className="mt-6" aria-live="polite">
          {imported ? (
            <div className="rounded-lg bg-emerald-50 p-4 text-emerald-800">
              <p className="font-medium">
                {report.importedCount} {report.importedCount === 1 ? 'contact' : 'contacts'} imported
              </p>
              <Link to="/contacts" className="text-sm underline">View contacts</Link>
            </div>
          ) : (
            <>
              <h2 className="text-lg font-semibold">Preview of {file.name}</h2>
              <p className="mt-1 text-sm text-slate-600">
                {report.totalRows} {report.totalRows === 1 ? 'row' : 'rows'}: {report.readyCount}{' '}
                ready to import,{' '}
                {report.duplicates.length} duplicate, {report.blocked.length} on your Do Not Contact
                list, {report.invalid.length} with errors. Nothing is saved yet.
              </p>
            </>
          )}

          {report.ignoredColumns.length > 0 && (
            <p className="mt-2 text-sm text-amber-700">
              Ignored columns: {report.ignoredColumns.join(', ')}
            </p>
          )}

          {!imported && report.preview.length > 0 && (
            <div className="mt-4 overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    {['Row', 'Name', 'Email', 'Company', 'Relationship'].map((title) => (
                      <th key={title} scope="col" className="px-3 py-2 font-medium">{title}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.preview.map((item) => (
                    <tr key={item.row}>
                      <td className="px-3 py-2 text-slate-500">{item.row}</td>
                      <td className="px-3 py-2">{item.fullName}</td>
                      <td className="px-3 py-2">{item.email}</td>
                      <td className="px-3 py-2">{item.company}</td>
                      <td className="px-3 py-2">{RELATIONSHIP_LABELS[item.relationshipType]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!imported && report.readyCount > report.preview.length && (
            <p className="mt-2 text-sm text-slate-500">
              Showing the first {report.preview.length} of {report.readyCount}.
            </p>
          )}

          {problems.length > 0 && (
            <div className="mt-4">
              <h3 className="text-sm font-semibold">Skipped rows</h3>
              <ul className="mt-1 space-y-1 text-sm wrap-break-word text-slate-600">
                {problems.slice(0, MAX_PROBLEMS_SHOWN).map((problem) => (
                  <li key={problem.row}>Row {problem.row}: {problem.text}</li>
                ))}
              </ul>
              {problems.length > MAX_PROBLEMS_SHOWN && (
                <p className="mt-1 text-sm text-slate-500">
                  And {problems.length - MAX_PROBLEMS_SHOWN} more.
                </p>
              )}
            </div>
          )}

          {!imported && (
            <button
              type="button"
              onClick={() => send(file, false)}
              disabled={busy || report.readyCount === 0}
              className="mt-5 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              Import {report.readyCount} {report.readyCount === 1 ? 'contact' : 'contacts'}
            </button>
          )}
        </section>
      )}
    </div>
  )
}