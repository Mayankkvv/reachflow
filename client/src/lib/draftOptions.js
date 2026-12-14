// The values must match the server. The labels are what people read
export const DRAFT_STATUS_LABELS = {
  drafted: 'Drafted',
  'under-review': 'Under review',
  approved: 'Approved',
  scheduled: 'Scheduled',
  sent: 'Sent',
  skipped: 'Skipped',
}

export const DRAFT_STATUS_STYLES = {
  drafted: 'bg-slate-100 text-slate-700',
  'under-review': 'bg-amber-50 text-amber-700',
  approved: 'bg-emerald-50 text-emerald-700',
  scheduled: 'bg-indigo-50 text-indigo-700',
  sent: 'bg-indigo-50 text-indigo-700',
  skipped: 'bg-slate-100 text-slate-600',
}

// The limits match the server, which has the final say
export const SUBJECT_MAX = 150
export const BODY_MAX = 3000

export const formatTime = (value) => new Date(value).toLocaleString()

export function describeSource(draft) {
  return draft.source === 'ai'
    ? 'Written by the AI'
    : `Edited by you, from version ${draft.basedOnVersion}`
}

// The server refuses to approve text with gaps such as [Name]. The page uses the
// same warning to disable the button early. The server still checks on its own
export const hasPlaceholderWarning = (draft) =>
  draft.warnings.some((warning) => warning.includes('placeholder'))

// Everything the user should read before approving
export function collectIssues(draft) {
  const claims = (draft.ai?.unsupportedClaims ?? []).map((claim) => `Unsupported claim: ${claim}`)
  return [...new Set([...draft.warnings, ...claims])]
}