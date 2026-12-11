// Turn any failed request into a message, plus messages for each field
export function readApiError(error) {
  const body = error.response?.data
  const fields = {}

  for (const item of body?.errors ?? []) {
    fields[item.field] ??= item.message
  }

  return {
    message: body?.message || 'Cannot reach the server. Please try again.',
    fields,
  }
}