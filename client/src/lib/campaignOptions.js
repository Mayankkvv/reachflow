// The values must match the server. The labels are what people read
export const CAMPAIGN_STATUS_LABELS = {
  active: 'Active',
  paused: 'Paused',
  completed: 'Completed',
}

const EMPTY_CAMPAIGN = {
  name: '',
  company: '',
  roleTitle: '',
  jobId: '',
  jobUrl: '',
  location: '',
  jobDescription: '',
  notes: '',
  resumeId: '',
  status: 'active',
}

// Takes only the editable fields: the server rejects id, createdAt, etc.
// The server sends the resume as { id, fileName }, but expects just "resumeId"
export function toCampaignForm(campaign) {
  const form = Object.fromEntries(
    Object.entries(EMPTY_CAMPAIGN).map(([key, fallback]) => [key, campaign?.[key] ?? fallback])
  )
  form.resumeId = campaign?.resume?.id ?? ''
  return form
}