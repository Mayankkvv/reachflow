import { apiClient } from './client.js'

// filters: { search, relationshipType, status, page }
export async function listContacts(filters, signal) {
  // Leave out empty filters: the server rejects "status="
  const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''))

  const response = await apiClient.get('/contacts', { params, signal })
  const data = response.data?.data
  if (!Array.isArray(data?.contacts)) throw new Error('Unexpected response from the API')
  return data // { contacts, pagination }
}

export async function createContact(contact) {
  const response = await apiClient.post('/contacts', contact)
  return response.data.data.contact
}

export async function updateContact(id, contact) {
  const response = await apiClient.put(`/contacts/${id}`, contact)
  return response.data.data.contact
}

export async function deleteContact(id) {
  await apiClient.delete(`/contacts/${id}`)
}