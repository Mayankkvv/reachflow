import { apiClient } from './client.js'

const draftsUrl = (campaignId, outreachId) => `/campaigns/${campaignId}/outreach/${outreachId}/drafts`

// Returns { person, drafts }. "person" says who the drafts are for; "drafts"
// are all versions, newest first
export async function listDrafts(campaignId, outreachId, signal) {
  const response = await apiClient.get(draftsUrl(campaignId, outreachId), { signal })
  const data = response.data?.data
  if (!data?.person || !Array.isArray(data.drafts)) throw new Error('Unexpected response from the API')
  return data
}

// Asks the AI to write a new version. This can take a while, so wait longer than usual
export async function generateDraft(campaignId, outreachId) {
  const response = await apiClient.post(draftsUrl(campaignId, outreachId), null, { timeout: 100000 })
  return response.data.data.draft
}

// Saves the user's own wording as a NEW version
export async function editDraft(campaignId, outreachId, draftId, { subject, body }) {
  const response = await apiClient.put(`${draftsUrl(campaignId, outreachId)}/${draftId}`, { subject, body })
  return response.data.data.draft
}

// status: "under-review" or "approved". acknowledgeWarnings: the user has read the warnings
export async function setDraftStatus(campaignId, outreachId, draftId, status, acknowledgeWarnings = false) {
  const response = await apiClient.post(`${draftsUrl(campaignId, outreachId)}/${draftId}/status`, {
    status,
    acknowledgeWarnings,
  })
  return response.data.data.draft
}