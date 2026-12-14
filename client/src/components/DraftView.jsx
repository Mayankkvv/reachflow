import { collectIssues, describeSource, DRAFT_STATUS_LABELS, DRAFT_STATUS_STYLES, formatTime } from '../lib/draftOptions.js'

// Shows one version of a draft. It never changes anything
export default function DraftView({ draft }) {
  const issues = collectIssues(draft)
  const ai = draft.ai

  return (
    <article className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">Version {draft.version}</span>
        <span className={`rounded-full px-2 py-0.5 text-xs ${DRAFT_STATUS_STYLES[draft.status]}`}>
          {DRAFT_STATUS_LABELS[draft.status] ?? draft.status}
        </span>
        <span className="text-slate-500">
          {describeSource(draft)} · {formatTime(draft.createdAt)}
        </span>
      </div>

      <p className="mt-4 font-semibold wrap-break-words">{draft.subject}</p>
      <p className="mt-3 text-sm whitespace-pre-wrap wrap-break-words text-slate-800">{draft.body}</p>

      {issues.length > 0 && (
        <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-medium">Check before approving</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {issues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </div>
      )}

      {draft.approval && (
        <p className="mt-4 text-sm text-slate-600">
          Approved {formatTime(draft.approval.approvedAt)}
          {draft.approval.acknowledgedWarnings ? ' after you confirmed the warnings above.' : '.'}
        </p>
      )}

      {draft.history.length > 1 && (
        <p className="mt-4 text-xs text-slate-500">
          History:{' '}
          {draft.history
            .map((entry) => `${DRAFT_STATUS_LABELS[entry.status] ?? entry.status} ${formatTime(entry.at)}`)
            .join(' → ')}
        </p>
      )}

      {ai ? (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-indigo-600">How the AI wrote this</summary>
          <div className="mt-2 space-y-3 text-slate-700">
            <p>{ai.personalizationReason}</p>

            <div>
              <p className="font-medium">Facts it used</p>
              {ai.factsUsed.length === 0 ? (
                <p className="text-slate-500">It did not name any.</p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {ai.factsUsed.map((fact) => (
                    <li key={fact.id}>
                      <span className="mr-2 font-mono text-xs text-slate-500">{fact.id}</span>
                      {fact.text}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {ai.missingInfo.length > 0 && (
              <div>
                <p className="font-medium">Details it did not have</p>
                <ul className="mt-1 list-disc pl-5">
                  {ai.missingInfo.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
            <p className="text-xs text-slate-500">Model: {ai.model}</p>
          </div>
        </details>
      ) : (
        <p className="mt-4 text-xs text-slate-500">
          You wrote this version. It is checked for placeholders, unknown links and email addresses.
        </p>
      )}
    </article>
  )
}