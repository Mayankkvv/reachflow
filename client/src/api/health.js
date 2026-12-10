import { apiClient } from './client.js'

export async function fetchHealth(signal) {
  const response = await apiClient.get('/health', {
    signal,
    // 503 is a real answer here ("database is down"), not a crash
    validateStatus: (status) => status === 200 || status === 503,
  })

  const health = response.data?.data
  if (!health?.status) {
    throw new Error('Unexpected response from the API')
  }
  return health
}