import { describeSource, DRAFT_STATUS_LABELS, DRAFT_STATUS_STYLES, formatTime } from '../lib/draftOptions.js'

// Older versions, read only. Nothing here can be changed or approved
export default function DraftVersions({ drafts }) {
  if (drafts.length === 0) return null

  return (
    <details className="mt-6">
      <summary className="cursor-pointer text-sm font-medium text-indigo-600">
        Older versions ({drafts.length})
      </summary>
      <ul className="mt-3 space-y-3">
        {drafts.map((draft) => (
          <li key={draft.id} className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
            <p className="flex flex-wrap items-center gap-2">
              <span className="font-medium">Version {draft.version}</span>
              <span className={`rounded-full px-2 py-0.5 text-xs ${DRAFT_STATUS_STYLES[draft.status]}`}>
                {DRAFT_STATUS_LABELS[draft.status] ?? draft.status}
              </span>
              <span className="text-slate-500">
                {describeSource(draft)} · {formatTime(draft.createdAt)}
              </span>
            </p>
            <p className="mt-2 font-medium wrap-break-words">{draft.subject}</p>
            <p className="mt-1 whitespace-pre-wrap wrap-break-words text-slate-700">{draft.body}</p>
            {draft.history.length > 0 && (
              <p className="mt-2 text-xs text-slate-500">
                History:{' '}
                {draft.history
                  .map((entry) => `${DRAFT_STATUS_LABELS[entry.status] ?? entry.status} ${formatTime(entry.at)}`)
                  .join(' → ')}
              </p>
            )}
          </li>
        ))}
      </ul>
    </details>
  )
}