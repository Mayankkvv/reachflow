import { useAuth } from '../hooks/useAuth.js'

export default function DashboardPage() {
  const { user } = useAuth()

  return (
    <section>
      <h1 className="text-2xl font-bold wrap-break-words">Welcome, {user.name}</h1>
      <p className="mt-2 text-slate-600 wrap-break-words">Signed in as {user.email}</p>
      <p className="mt-6 text-slate-600">
        Contacts, campaigns and drafts will appear here as we build them.
      </p>
    </section>
  )
}