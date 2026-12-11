import { Link, useLocation } from 'react-router'
import AuthForm from '../components/AuthForm.jsx'
import { useAuth } from '../hooks/useAuth.js'

const FIELDS = [
  { name: 'name', label: 'Name', type: 'text', autoComplete: 'name', minLength: 2 },
  { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
  {
    name: 'password',
    label: 'Password',
    type: 'password',
    autoComplete: 'new-password',
    minLength: 15,
    hint: 'At least 15 characters. A short sentence works well.',
  },
]

export default function RegisterPage() {
  const { register } = useAuth()
  const location = useLocation()

  return (
    <AuthForm
      title="Create your account"
      fields={FIELDS}
      submitLabel="Create account"
      onSubmit={register}
      footer={
        <>
          Already registered?{' '}
          <Link to="/login" state={location.state} className="text-indigo-600 underline">
            Log in
          </Link>
        </>
      }
    />
  )
}