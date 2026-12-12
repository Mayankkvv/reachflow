import { apiClient } from './client.js'

// filters: { status, page }
export async function listCampaigns(filters, signal) {
  // Leave out empty filters: the server rejects "status="
  const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''))

  const response = await apiClient.get('/campaigns', { params, signal })
  const data = response.data?.data
  if (!Array.isArray(data?.campaigns)) throw new Error('Unexpected response from the API')
  return data // { campaigns, pagination }
}

export async function getCampaign(id, signal) {
  const response = await apiClient.get(`/campaigns/${id}`, { signal })
  return response.data.data.campaign
}

export async function createCampaign(campaign) {
  const response = await apiClient.post('/campaigns', campaign)
  return response.data.data.campaign
}

// Replaces the whole campaign, so always send every field
export async function updateCampaign(id, campaign) {
  const response = await apiClient.put(`/campaigns/${id}`, campaign)
  return response.data.data.campaign
}

export async function deleteCampaign(id) {
  await apiClient.delete(`/campaigns/${id}`)
}