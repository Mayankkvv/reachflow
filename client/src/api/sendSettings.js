import { apiClient } from './client.js'

// { timeZone, days, startTime, endTime, dailyLimit, saved, summary, maxDailyLimit }
// saved is false while the user has never saved: these are then the defaults
export async function getSendSettings(signal) {
  const response = await apiClient.get('/settings/sending', { signal })
  const data = response.data?.data
  if (!data?.settings) throw new Error('Unexpected response from the API')
  return data.settings
}

export async function saveSendSettings(settings) {
  const response = await apiClient.put('/settings/sending', settings)
  return response.data.data.settings
}
