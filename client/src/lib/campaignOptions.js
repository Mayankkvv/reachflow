// The values must match the server. The labels are what people read
export const CAMPAIGN_STATUS_LABELS = {
  active: 'Active',
  paused: 'Paused',
  completed: 'Completed',
}

// Where a person is in a campaign. Only "New" is used until drafts are added
export const OUTREACH_STAGE_LABELS = {
  new: 'New',
  drafted: 'Drafted',
  approved: 'Approved',
  scheduled: 'Scheduled',
  sent: 'Sent',
  replied: 'Replied',
  'referral-received': 'Referral received',
  declined: 'Declined',
  'no-response': 'No response',
  'do-not-contact': 'Do Not Contact',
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