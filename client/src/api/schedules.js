import { apiClient } from './client.js'

// Everything scheduled, in every campaign:
// { upcoming: [...], recent: [...], today: { sent, limit } }
export async function getScheduleOverview(signal) {
  const response = await apiClient.get('/schedules', { signal })
  const data = response.data?.data
  if (!data || !Array.isArray(data.upcoming) || !Array.isArray(data.recent)) {
    throw new Error('Unexpected response from the API')
  }
  return data
}
