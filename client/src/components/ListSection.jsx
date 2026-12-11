import { Plus, Trash2 } from 'lucide-react'
import FormField from './FormField.jsx'
import FormSection from './FormSection.jsx'

// A section holding several similar entries (projects, experience)
export default function ListSection({
  title,
  itemLabel,
  path,
  items,
  fields,
  max,
  errorFor,
  onChange,
  onAdd,
  onRemove,
}) {
  function confirmRemove(index) {
    if (window.confirm(`Remove this ${itemLabel}?`)) onRemove(index)
  }

  return (
    <FormSection title={title}>
      {items.length === 0 && <p className="text-sm text-slate-500">Nothing added yet.</p>}

      {items.map((item, index) => (
        <div key={item.key} className="space-y-3 rounded-lg border border-slate-200 p-4">
          {fields.map((field) => (
            <FormField
              key={field.name}
              {...field}
              name={`${path}.${index}.${field.name}`}
              value={item[field.name]}
              onChange={(event) => onChange(index, field.name, event.target.value)}
              error={errorFor(`${path}.${index}.${field.name}`)}
            />
          ))}
          <button
            type="button"
            onClick={() => confirmRemove(index)}
            className="flex items-center gap-1 text-sm text-red-600 hover:underline"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Remove {itemLabel}
          </button>
        </div>
      ))}

      {items.length < max && (
        <button
          type="button"
          onClick={onAdd}
          className="flex items-center gap-1 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100"
        >
          <Plus className="size-4" aria-hidden="true" />
          Add {itemLabel}
        </button>
      )}
    </FormSection>
  )
}