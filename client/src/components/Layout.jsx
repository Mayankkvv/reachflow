import { Send } from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router'

function navClass({ isActive }) {
  const base = 'rounded-md px-3 py-2 text-sm font-medium'
  return isActive
    ? `${base} bg-indigo-50 text-indigo-700`
    : `${base} text-slate-600 hover:bg-slate-100`
}

export default function Layout() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 text-lg font-semibold">
            <Send className="size-5 text-indigo-600" aria-hidden="true" />
            ReachFlow
          </Link>
          <nav className="flex gap-1">
            <NavLink to="/" end className={navClass}>Home</NavLink>
            <NavLink to="/status" className={navClass}>System status</NavLink>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-10">
        {/* The current page is rendered here */}
        <Outlet />
      </main>
    </div>
  )
}