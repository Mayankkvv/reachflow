import { apiClient } from './client.js'

// { configured, account }. "account" is null until Gmail is connected.
// The server never sends any token
export async function getGmailStatus(signal) {
  const response = await apiClient.get('/gmail', { signal })
  const data = response.data?.data
  if (typeof data?.configured !== 'boolean') throw new Error('Unexpected response from the API')
  return data
}

// Returns the Google address to open. The browser then leaves ReachFlow for a moment
export async function startGmailConnect() {
  const response = await apiClient.post('/gmail/connect')
  return response.data.data.url
}

// Asks Google for a fresh permission, to prove the saved connection still works.
// Sends nothing. Returns the server's message
export async function checkGmail() {
  const response = await apiClient.post('/gmail/check', null, { timeout: 30000 })
  return response.data.message
}

export async function disconnectGmail() {
  const response = await apiClient.delete('/gmail', { timeout: 30000 })
  return response.data.message
}