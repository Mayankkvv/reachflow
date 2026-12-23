import { LogOut, Send } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { readApiError } from '../api/errors.js'
import { useAuth } from '../hooks/useAuth.js'

function navClass({ isActive }) {
  const base = 'rounded-md px-3 py-2 text-sm font-medium'
  return isActive
    ? `${base} bg-indigo-50 text-indigo-700`
    : `${base} text-slate-600 hover:bg-slate-100`
}

export default function Layout() {
  const { status, logout } = useAuth()
  const [logoutError, setLogoutError] = useState('')
  const loggedIn = status === 'authenticated'

  async function handleLogout() {
    setLogoutError('')
    try {
      await logout()
    } catch (failure) {
      setLogoutError(readApiError(failure).message)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 text-lg font-semibold">
            <Send className="size-5 text-indigo-600" aria-hidden="true" />
            ReachFlow
          </Link>
          <nav className="flex flex-wrap items-center gap-1">
            <NavLink to="/" end className={navClass}>Home</NavLink>
            <NavLink to="/status" className={navClass}>Status</NavLink>
            {loggedIn && (
              <>
                <NavLink to="/dashboard" className={navClass}>Dashboard</NavLink>
                <NavLink to="/profile" className={navClass}>Profile</NavLink>
                <NavLink to="/resumes" className={navClass}>Resumes</NavLink>
                <NavLink to="/contacts" className={navClass}>Contacts</NavLink>
                <NavLink to="/campaigns" className={navClass}>Campaigns</NavLink>
                <NavLink to="/scheduled" className={navClass}>Scheduled</NavLink>
                <NavLink to="/gmail" className={navClass}>Gmail</NavLink>
                <NavLink to="/settings/sending" className={navClass}>Sending</NavLink>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-1 rounded-md px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  Log out
                </button>
              </>
            )}
            {(status === 'guest' || status === 'error') && (
              <>
                <NavLink to="/login" className={navClass}>Log in</NavLink>
                <NavLink to="/register" className={navClass}>Sign up</NavLink>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10">
        {logoutError && (
          <p role="alert" className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            Log out failed. {logoutError}
          </p>
        )}
        {/* The current page is rendered here */}
        <Outlet />
      </main>
    </div>
  )
}
