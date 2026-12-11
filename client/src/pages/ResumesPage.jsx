import { Download, FileText, LoaderCircle, Trash2, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import { readApiError } from '../api/errors.js'
import { deleteResume, listResumes, resumeFileUrl, uploadResume } from '../api/resumes.js'

// Must match the limits on the server, which does the real checking
const MAX_BYTES = 2 * 1024 * 1024
const MAX_RESUMES = 5

const formatSize = (bytes) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`

export default function ResumesPage() {
  const [resumes, setResumes] = useState(null) // null until loaded
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null) // outcome of the last action

  useEffect(() => {
    const controller = new AbortController()

    listResumes(controller.signal)
      .then(setResumes)
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(readApiError(error).message)
      })

    return () => controller.abort()
  }, [attempt])

  // Runs an upload or delete and shows what happened
  async function run(action, successMessage) {
    setBusy(true)
    setResult(null)

    try {
      await action()
      setResult({ ok: true, message: successMessage })
    } catch (error) {
      setResult({ ok: false, message: readApiError(error).message })
    } finally {
      setBusy(false)
    }
  }

  function handleFile(event) {
    const input = event.target
    const file = input.files[0]
    input.value = '' // lets the same file be chosen again
    if (!file) return

    if (file.size > MAX_BYTES) {
      setResult({ ok: false, message: 'The file must be 2 MB or smaller' })
      return
    }

    run(async () => {
      const resume = await uploadResume(file)
      setResumes((current) => [resume, ...current])
    }, 'Resume uploaded')
  }

  function handleDelete(resume) {
    if (!window.confirm(`Delete "${resume.fileName}"? This cannot be undone.`)) return

    run(async () => {
      await deleteResume(resume.id)
      setResumes((current) => current.filter((item) => item.id !== resume.id))
    }, 'Resume deleted')
  }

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

  if (!resumes) return <p className="text-slate-500" role="status">Loading resumes…</p>

  const full = resumes.length >= MAX_RESUMES

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">Resumes</h1>
      <p className="mt-1 text-slate-600">
        Upload up to {MAX_RESUMES} PDF files, 2 MB each. Later you will choose one for each job
        campaign.
      </p>

      <div className="mt-6 rounded-lg border border-dashed border-slate-300 bg-white p-5">
        <label htmlFor="resume-file" className="flex items-center gap-2 text-sm font-medium">
          {busy ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Upload className="size-4" aria-hidden="true" />
          )}
          Upload a PDF resume
        </label>
        <input
          id="resume-file"
          type="file"
          accept="application/pdf,.pdf"
          onChange={handleFile}
          disabled={busy || full}
          className="mt-3 block w-full text-sm text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-indigo-600 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white disabled:opacity-60"
        />
        {full && (
          <p className="mt-2 text-sm text-amber-700">Delete a resume to upload another one.</p>
        )}
      </div>

      {result && (
        <p
          role={result.ok ? 'status' : 'alert'}
          className={`mt-3 text-sm ${result.ok ? 'text-emerald-700' : 'text-red-700'}`}
        >
          {result.message}
        </p>
      )}

      {resumes.length === 0 ? (
        <p className="mt-6 text-slate-500">No resumes uploaded yet.</p>
      ) : (
        <ul className="mt-6 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {resumes.map((resume) => (
            <li key={resume.id} className="flex items-center gap-3 p-4">
              <FileText className="size-5 shrink-0 text-indigo-600" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{resume.fileName}</p>
                <p className="text-xs text-slate-500">
                  {formatSize(resume.size)} · {new Date(resume.uploadedAt).toLocaleDateString()}
                </p>
              </div>
              <a
                href={resumeFileUrl(resume.id)}
                aria-label={`Download ${resume.fileName}`}
                className="rounded-md p-2 text-slate-600 hover:bg-slate-100"
              >
                <Download className="size-4" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => handleDelete(resume)}
                disabled={busy}
                aria-label={`Delete ${resume.fileName}`}
                className="rounded-md p-2 text-red-600 hover:bg-red-50 disabled:opacity-60"
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}