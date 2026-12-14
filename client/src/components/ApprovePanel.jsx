import { useState } from 'react'

// The last question before approving. Approving does not send anything.
// If there are warnings, the user must say they have read them
export default function ApprovePanel({ issues, busy, onConfirm, onCancel }) {
  const [confirmed, setConfirmed] = useState(false)
  const needsConfirm = issues.length > 0

  return (
    <section
      aria-label="Approve this draft"
      className="rounded-lg border border-emerald-200 bg-emerald-50 p-5 text-sm"
    >
      <p className="font-medium text-emerald-900">Approve this email?</p>
      <p className="mt-1 text-emerald-900">
        Approving does not send it. It only marks this exact text as ready. If you change the text,
        the approval is cancelled.
      </p>

      {needsConfirm && (
        <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
          <p className="font-medium">This draft has warnings</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
          <label className="mt-3 flex items-start gap-2">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
              className="mt-0.5"
            />
            <span>I have read these warnings and still want to approve this email</span>
          </label>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => onConfirm(needsConfirm && confirmed)}
          disabled={busy || (needsConfirm && !confirmed)}
          className="rounded-md bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {busy ? 'Approving…' : 'Yes, approve'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 hover:bg-slate-50 disabled:opacity-60"
        >
          Cancel
        </button>
      </div>
    </section>
  )
}