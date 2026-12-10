import { Link } from 'react-router'

export default function HomePage() {
  return (
    <section className="max-w-2xl">
      <h1 className="text-3xl font-bold tracking-tight">
        Referral outreach, organised
      </h1>
      <p className="mt-3 text-slate-600">
        ReachFlow will help you manage contacts, draft messages and track
        follow-ups. Nothing is sent without your approval. It is in early
        development.
      </p>
      <Link
        to="/status"
        className="mt-6 inline-block rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
      >
        Check system status
      </Link>
    </section>
  )
}