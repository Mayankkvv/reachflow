import { apiClient } from './client.js'

const repliesUrl = (campaignId, outreachId) => `/campaigns/${campaignId}/outreach/${outreachId}/replies`

// What was found so far for one person: { replies: [{ id, kind, fromAddress, receivedAt, detectedAt }],
// lastCheckedAt }. kind is "reply", "auto-reply" or "bounce". Reads ReachFlow's own records, not Gmail.
// lastCheckedAt is when Gmail was last asked (by the button or by the worker), or null
export async function getReplies(campaignId, outreachId, signal) {
  const response = await apiClient.get(repliesUrl(campaignId, outreachId), { signal })
  const replies = response.data?.data?.replies
  if (!Array.isArray(replies)) throw new Error('Unexpected response from the API')
  return { replies, lastCheckedAt: response.data.data.lastCheckedAt ?? null }
}

// Asks Gmail about the ONE thread of the email sent to this person. Read-only: it changes
// nothing except saving what it finds. Returns { found, added, checkedAt, replies } and the
// short message from the server
export async function checkReplies(campaignId, outreachId) {
  const response = await apiClient.post(`${repliesUrl(campaignId, outreachId)}/check`)
  const data = response.data?.data
  if (!data || !Array.isArray(data.replies)) throw new Error('Unexpected response from the API')
  return { ...data, message: response.data.message }
}
