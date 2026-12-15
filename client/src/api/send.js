import { apiClient } from './client.js'

const sendUrl = (campaignId, outreachId, draftId) =>
  `/campaigns/${campaignId}/outreach/${outreachId}/drafts/${draftId}`

// Asks the server whether this exact draft can be sent right now, and what would go out.
// Sends nothing. Returns { ready, problems, from, to, subject, attachment, previousAttempt }
export async function getSendPreview(campaignId, outreachId, draftId, signal) {
  const response = await apiClient.get(`${sendUrl(campaignId, outreachId, draftId)}/send-preview`, { signal })
  const preview = response.data?.data?.preview
  if (!preview || !Array.isArray(preview.problems)) throw new Error('Unexpected response from the API')
  return preview
}

// THE ONE CALL THAT SENDS AN EMAIL. Only call it after the user has confirmed.
// "confirm: true" is required by the server too, so a stray request cannot send.
// Gmail can be slow, so wait longer than usual
export async function sendDraft(campaignId, outreachId, draftId) {
  const response = await apiClient.post(
    `${sendUrl(campaignId, outreachId, draftId)}/send`,
    { confirm: true },
    { timeout: 60000 },
  )
  return response.data
}