import { apiClient } from './client.js'

const deliveryUrl = (campaignId, outreachId) => `/campaigns/${campaignId}/outreach/${outreachId}/delivery`

// What happened to this person's email: null if nothing was ever tried, otherwise
// { status, from, to, subject, sentAt, at, needsCheck, inProgress, canResolve }
export async function getDelivery(campaignId, outreachId, signal) {
  const response = await apiClient.get(deliveryUrl(campaignId, outreachId), { signal })
  const data = response.data?.data
  if (!data || !('delivery' in data)) throw new Error('Unexpected response from the API')
  return data.delivery
}

// The user looked in their Gmail Sent folder: outcome is "sent" or "not-sent".
// This changes ReachFlow's record only. It sends nothing
export async function resolveDelivery(campaignId, outreachId, outcome) {
  const response = await apiClient.post(`${deliveryUrl(campaignId, outreachId)}/resolve`, {
    outcome,
    confirm: true,
  })
  return response.data
}
