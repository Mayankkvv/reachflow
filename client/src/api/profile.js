import { apiClient } from './client.js'

export async function getProfile(signal) {
  const response = await apiClient.get('/profile', { signal })
  const data = response.data?.data
  if (!data || !('profile' in data)) throw new Error('Unexpected response from the API')
  return data.profile // null if nothing has been saved yet
}

export async function saveProfile(profile) {
  const response = await apiClient.put('/profile', profile)
  return response.data.data.profile
}