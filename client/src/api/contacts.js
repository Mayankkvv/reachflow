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

// With dryRun true the server only checks the file and saves nothing
export async function importContacts(file, dryRun) {
  const form = new FormData()
  form.append('file', file) // the server expects this field name

  const response = await apiClient.post('/contacts/import', form, {
    params: { dryRun },
    timeout: 60000,
  })
  return response.data.data
}

// A Do Not Contact person is never imported, added or emailed
export async function markDoNotContact(id) {
  const response = await apiClient.post(`/contacts/${id}/do-not-contact`)
  return response.data.data.contact
}

export async function allowContact(id) {
  const response = await apiClient.delete(`/contacts/${id}/do-not-contact`)
  return response.data.data.contact
}