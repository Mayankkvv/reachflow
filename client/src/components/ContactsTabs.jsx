import { NavLink, Outlet } from 'react-router'

function tabClass({ isActive }) {
  const base = '-mb-px border-b-2 px-1 pb-2 text-sm font-medium'
  return isActive
    ? `${base} border-indigo-600 text-indigo-700`
    : `${base} border-transparent text-slate-500 hover:text-slate-800`
}

export default function ContactsTabs() {
  return (
    <>
      <nav
        aria-label="Contacts"
        className="mx-auto mb-6 flex max-w-3xl gap-5 border-b border-slate-200"
      >
        {/* "end" stops this tab staying active on /contacts/import */}
        <NavLink to="/contacts" end className={tabClass}>All contacts</NavLink>
        <NavLink to="/contacts/import" className={tabClass}>Import CSV</NavLink>
      </nav>
      {/* The chosen page is rendered here */}
      <Outlet />
    </>
  )
}