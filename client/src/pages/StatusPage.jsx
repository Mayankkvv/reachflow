import { CircleCheck, CircleX, LoaderCircle, RefreshCw, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { fetchHealth } from '../api/health.js'

// What to show for each possible state
const VIEWS = {
  loading: {
    Icon: LoaderCircle,
    iconClass: 'animate-spin text-slate-400',
    title: 'Checking…',
    hint: 'Contacting the API.',
  },
  ok: {
    Icon: CircleCheck,
    iconClass: 'text-emerald-600',
    title: 'All systems working',
    hint: 'The API and database are connected.',
  },
  degraded: {
    Icon: TriangleAlert,
    iconClass: 'text-amber-600',
    title: 'Database unavailable',
    hint: 'The API is running but cannot reach MongoDB.',
  },
  unreachable: {
    Icon: CircleX,
    iconClass: 'text-red-600',
    title: 'API unreachable',
    hint: 'Check that the backend server is running.',
  },
}

export default function StatusPage() {
  const [status, setStatus] = useState('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    // Cancels the request if the page closes before the answer arrives
    const controller = new AbortController()

    fetchHealth(controller.signal)
      .then((health) => setStatus(health.status === 'ok' ? 'ok' : 'degraded'))
      .catch(() => {
        if (!controller.signal.aborted) setStatus('unreachable')
      })

    return () => controller.abort()
  }, [attempt])

  function checkAgain() {
    setStatus('loading')
    setAttempt((count) => count + 1)
  }

  const { Icon, iconClass, title, hint } = VIEWS[status]

  return (
    <section className="max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-start gap-3" role="status">
        <Icon className={`size-6 shrink-0 ${iconClass}`} aria-hidden="true" />
        <div>
          <h1 className="text-lg font-semibold">{title}</h1>
          <p className="text-sm text-slate-600">{hint}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={checkAgain}
        disabled={status === 'loading'}
        className="mt-5 inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-50"
      >
        <RefreshCw className="size-4" aria-hidden="true" />
        Check again
      </button>
    </section>
  )
}