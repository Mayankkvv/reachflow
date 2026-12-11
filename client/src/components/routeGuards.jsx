import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../hooks/useAuth.js'

function Loading() {
  return <p className="text-slate-500" role="status">Loading…</p>
}

// Pages only for logged-in users
export function ProtectedRoute() {
  const { status, retry } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <Loading />

  if (status === 'error') {
    return (
      <div role="alert">
        <p className="text-slate-700">Cannot reach the server.</p>
        <button type="button" onClick={retry} className="mt-3 text-indigo-600 underline">
          Try again
        </button>
      </div>
    )
  }

  if (status === 'guest') {
    // Remember where they were going, so login can send them back
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return <Outlet />
}

// Login and register pages: logged-in users are sent onwards
export function GuestRoute() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <Loading />

  if (status === 'authenticated') {
    return <Navigate to={location.state?.from ?? '/dashboard'} replace />
  }

  return <Outlet />
}