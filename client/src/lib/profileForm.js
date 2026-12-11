// Converts between what the API stores and what form inputs need

let lastKey = 0
const newKey = () => (lastKey += 1) // stable React key for list items

export const emptyProject = () => ({
  key: newKey(),
  name: '',
  description: '',
  achievements: '',
  url: '',
})

export const emptyExperience = () => ({
  key: newKey(),
  title: '',
  organization: '',
  type: 'internship',
  startDate: '',
  endDate: '',
  description: '',
})

// API -> form: inputs work with strings
export function toForm(profile, userName) {
  return {
    fullName: profile?.fullName ?? userName,
    college: profile?.college ?? '',
    degree: profile?.degree ?? '',
    graduationYear: String(profile?.graduationYear ?? ''),
    introduction: profile?.introduction ?? '',
    skills: (profile?.skills ?? []).join(', '),
    projects: (profile?.projects ?? []).map((project) => ({
      ...emptyProject(),
      ...project,
      achievements: (project.achievements ?? []).join('\n'),
    })),
    experience: (profile?.experience ?? []).map((item) => ({ ...emptyExperience(), ...item })),
    links: { github: '', linkedin: '', portfolio: '', ...profile?.links },
  }
}

const splitList = (value, separator) =>
  value
    .split(separator)
    .map((item) => item.trim())
    .filter(Boolean)

const withoutKey = (item) => {
  const copy = { ...item }
  delete copy.key // the server rejects unknown fields
  return copy
}

// Form -> API
export function toPayload(form) {
  return {
    ...form,
    graduationYear: form.graduationYear === '' ? null : Number(form.graduationYear),
    skills: splitList(form.skills, ','),
    projects: form.projects.map((project) => ({
      ...withoutKey(project),
      achievements: splitList(project.achievements, '\n'),
    })),
    experience: form.experience.map(withoutKey),
  }
}