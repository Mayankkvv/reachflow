import { apiClient } from './client.js'

export async function listResumes(signal) {
  const response = await apiClient.get('/resumes', { signal })
  const resumes = response.data?.data?.resumes
  if (!Array.isArray(resumes)) throw new Error('Unexpected response from the API')
  return resumes
}

export async function uploadResume(file) {
  const form = new FormData()
  form.append('resume', file) // the server expects this field name

  // Uploads can be slow, so allow more time than usual
  const response = await apiClient.post('/resumes', form, { timeout: 60000 })
  return response.data.data.resume
}

export async function deleteResume(id) {
  await apiClient.delete(`/resumes/${id}`)
}

// A normal link: the browser sends the login cookie by itself
export const resumeFileUrl = (id) => `/api/resumes/${id}/file`