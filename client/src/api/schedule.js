import { apiClient } from './client.js'

const scheduleUrl = (campaignId, outreachId) => `/campaigns/${campaignId}/outreach/${outreachId}/schedule`

// The schedule for one person: null if there is none, otherwise
// { status, sendAt, draftVersion, outcome, note, canCancel, history }
export async function getSchedule(campaignId, outreachId, signal) {
  const response = await apiClient.get(scheduleUrl(campaignId, outreachId), { signal })
  const data = response.data?.data
  if (!data || !('schedule' in data)) throw new Error('Unexpected response from the API')
  return data.schedule
}

// "Send THIS approved draft at THIS time". Nothing is sent now. sendAt must be an ISO time with
// an offset (toISOString gives one), and confirm: true is the user's explicit yes
export async function createSchedule(campaignId, outreachId, draftId, sendAt) {
  const response = await apiClient.post(
    `/campaigns/${campaignId}/outreach/${outreachId}/drafts/${draftId}/schedule`,
    { sendAt, confirm: true },
  )
  return response.data.data.schedule
}

// Only works while the schedule is still waiting
export async function cancelSchedule(campaignId, outreachId) {
  const response = await apiClient.delete(scheduleUrl(campaignId, outreachId))
  return response.data.data.schedule
}
