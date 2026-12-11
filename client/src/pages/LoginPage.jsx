import { Link, useLocation } from 'react-router'
import AuthForm from '../components/AuthForm.jsx'
import { useAuth } from '../hooks/useAuth.js'

const FIELDS = [
  { name: 'email', label: 'Email', type: 'email', autoComplete: 'email' },
  { name: 'password', label: 'Password', type: 'password', autoComplete: 'current-password' },
]

export default function LoginPage() {
  const { login } = useAuth()
  const location = useLocation()

  return (
    <AuthForm
      title="Log in"
      fields={FIELDS}
      submitLabel="Log in"
      onSubmit={login}
      footer={
        <>
          New here?{' '}
          <Link to="/register" state={location.state} className="text-indigo-600 underline">
            Create an account
          </Link>
        </>
      }
    />
  )
}