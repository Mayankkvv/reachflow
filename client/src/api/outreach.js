import { apiClient } from './client.js'

export async function listOutreach(campaignId, page, signal) {
  const response = await apiClient.get(`/campaigns/${campaignId}/outreach`, {
    params: { page },
    signal,
  })
  const data = response.data?.data
  if (!Array.isArray(data?.outreach)) throw new Error('Unexpected response from the API')
  return data // { outreach, pagination }
}

// Returns { added, alreadyLinked, skipped: [{ contactId, reason }] }
export async function linkContacts(campaignId, contactIds) {
  const response = await apiClient.post(`/campaigns/${campaignId}/outreach`, { contactIds })
  return response.data.data
}

export async function unlinkContact(campaignId, outreachId) {
  await apiClient.delete(`/campaigns/${campaignId}/outreach/${outreachId}`)
}