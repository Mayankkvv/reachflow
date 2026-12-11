import { apiClient } from './client.js'

// The browser stores and sends the session cookie. We never touch the token
export async function getCurrentUser(signal) {
  const response = await apiClient.get('/auth/me', { signal })
  const user = response.data?.data?.user
  if (!user) throw new Error('Unexpected response from the API')
  return user
}

export async function login(credentials) {
  const response = await apiClient.post('/auth/login', credentials)
  return response.data.data.user
}

export async function register(details) {
  await apiClient.post('/auth/register', details)
}

export async function logout() {
  await apiClient.post('/auth/logout')
}