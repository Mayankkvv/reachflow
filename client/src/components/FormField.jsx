// "as" chooses the control: input (default), textarea or select
export default function FormField({ label, name, error, hint, as: Control = 'input', ...props }) {
  const messageId = `${name}-message`
  const border = error ? 'border-red-500' : 'border-slate-300'

  return (
    <div>
      <label htmlFor={name} className="block text-sm font-medium">
        {label}
      </label>
      <Control
        id={name}
        name={name}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? messageId : undefined}
        className={`mt-1 w-full rounded-md border ${border} bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-indigo-600`}
        {...props}
      />
      {(error || hint) && (
        <p id={messageId} className={`mt-1 text-sm ${error ? 'text-red-600' : 'text-slate-500'}`}>
          {error || hint}
        </p>
      )}
    </div>
  )
}