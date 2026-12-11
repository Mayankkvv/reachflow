// The values must match the server. The labels are what people read
export const RELATIONSHIP_LABELS = {
  alumni: 'Alumni',
  'college-senior': 'College Senior',
  hr: 'HR',
  recruiter: 'Recruiter',
  employee: 'Employee',
  other: 'Other',
}

export const STATUS_LABELS = {
  active: 'Active',
  archived: 'Archived',
}

const EMPTY_CONTACT = {
  fullName: '',
  email: '',
  company: '',
  jobTitle: '',
  relationshipType: 'other',
  linkedinUrl: '',
  notes: '',
  status: 'active',
}

// Takes only the editable fields: the server rejects id, createdAt, etc.
export function toContactForm(contact) {
  return Object.fromEntries(
    Object.entries(EMPTY_CONTACT).map(([key, fallback]) => [key, contact?.[key] ?? fallback])
  )
}