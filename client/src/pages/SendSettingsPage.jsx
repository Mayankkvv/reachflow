import { LoaderCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { readApiError } from '../api/errors.js'
import { getSendSettings, saveSendSettings } from '../api/sendSettings.js'
import { DAYS, timeZoneChoices, toForm, toPayload } from '../lib/sendSettingsForm.js'

export default function SendSettingsPage() {
  const [form, setForm] = useState(null) // null until loaded
  const [maxLimit, setMaxLimit] = useState(50)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    getSendSettings(controller.signal)
      .then((settings) => {
        setMaxLimit(settings.maxDailyLimit)
        setForm(toForm(settings))
        setDirty(!settings.saved) // defaults are shown, but nothing is saved until the user says so
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(readApiError(error).message)
      })
    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    if (!dirty) return
    const warn = (event) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function edit(change) {
    setForm((current) => ({ ...current, ...change }))
    setDirty(true)
    setResult(null)
  }

  function toggleDay(day) {
    const days = form.days.includes(day) ? form.days.filter((d) => d !== day) : [...form.days, day]
    edit({ days })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setResult(null)
    try {
      const saved = await saveSendSettings(toPayload(form))
      setForm(toForm(saved))
      setDirty(false)
      setResult({ ok: true, message: `Saved. ReachFlow may send ${saved.summary}, up to ${saved.dailyLimit} a day.` })
    } catch (error) {
      setResult({ ok: false, ...readApiError(error) })
    } finally {
      setSaving(false)
    }
  }

  if (loadError) {
    return (
      <div role="alert">
        <p>{loadError}</p>
        <button
          type="button"
          onClick={() => {
            setLoadError('')
            setAttempt((count) => count + 1)
          }}
          className="mt-3 text-indigo-600 underline"
        >
          Try again
        </button>
      </div>
    )
  }

  if (!form) return <p className="text-slate-500" role="status">Loading sending settings…</p>

  const errors = result?.fields ?? {}
  const inputClass = 'mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 disabled:bg-slate-100'
  const fieldError = (name) =>
    errors[name] && (
      <p role="alert" className="mt-1 text-sm text-red-700">
        {errors[name]}
      </p>
    )

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">Sending settings</h1>
      <p className="mt-1 text-slate-600">
        When ReachFlow may send the emails you schedule, and how many it may send in one day. These limits keep
        your outreach small and personal.
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-6">
        <fieldset disabled={saving} className="min-w-0 space-y-6 rounded-lg border border-slate-200 bg-white p-5">
          <div>
            <label htmlFor="timeZone" className="font-medium">Your time zone</label>
            <select
              id="timeZone"
              value={form.timeZone}
              onChange={(event) => edit({ timeZone: event.target.value })}
              className={inputClass}
            >
              {timeZoneChoices(form.timeZone).map((zone) => (
                <option key={zone} value={zone}>{zone}</option>
              ))}
            </select>
            {fieldError('timeZone')}
          </div>

          <fieldset>
            <legend className="font-medium">Days when sending is allowed</legend>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
              {DAYS.map((day) => (
                <label key={day.value} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={form.days.includes(day.value)}
                    onChange={() => toggleDay(day.value)}
                  />
                  {day.label}
                </label>
              ))}
            </div>
            {fieldError('days')}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="startTime" className="font-medium">From</label>
              <input
                id="startTime"
                type="time"
                value={form.startTime}
                onChange={(event) => edit({ startTime: event.target.value })}
                className={inputClass}
              />
              {fieldError('startTime')}
            </div>
            <div>
              <label htmlFor="endTime" className="font-medium">Until</label>
              <input
                id="endTime"
                type="time"
                value={form.endTime}
                disabled={form.untilMidnight}
                onChange={(event) => edit({ endTime: event.target.value })}
                className={inputClass}
              />
              <label className="mt-2 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.untilMidnight}
                  onChange={(event) => edit({ untilMidnight: event.target.checked })}
                />
                Until the end of the day
              </label>
              {fieldError('endTime')}
            </div>
          </div>

          <div>
            <label htmlFor="dailyLimit" className="font-medium">Emails per day</label>
            <input
              id="dailyLimit"
              type="number"
              inputMode="numeric"
              min={1}
              max={maxLimit}
              value={form.dailyLimit}
              onChange={(event) => edit({ dailyLimit: event.target.value })}
              className={`${inputClass} max-w-[8rem]`}
            />
            <p className="mt-1 text-sm text-slate-600">
              From 1 to {maxLimit}. Counted per calendar day in your time zone, for every email ReachFlow sends,
              including the ones you send with "Send now".
            </p>
            {fieldError('dailyLimit')}
          </div>

          <div>
            <label htmlFor="minGapMinutes" className="font-medium">Minutes between emails</label>
            <input
              id="minGapMinutes"
              type="number"
              inputMode="numeric"
              min={0}
              max={240}
              value={form.minGapMinutes}
              onChange={(event) => edit({ minGapMinutes: event.target.value })}
              className={`${inputClass} max-w-[8rem]`}
            />
            <p className="mt-1 text-sm text-slate-600">
              At least this long between one email and the next, so they do not go out back to back. 0 switches it
              off. This is about pacing your outreach. It is not a way around Gmail's own checks.
            </p>
            {fieldError('minGapMinutes')}
          </div>
        </fieldset>

        <div className="mt-5 text-sm text-slate-600">
          <p>
            The hours apply to scheduled emails: you cannot schedule outside them, and the worker will not send
            outside them. "Send now" is your own decision at that moment, so only the daily limit applies to it.
          </p>
        </div>

        <div className="mt-4 border-t border-slate-200 py-3">
          {result && (
            <p role={result.ok ? 'status' : 'alert'} className={`mb-2 text-sm ${result.ok ? 'text-emerald-700' : 'text-red-700'}`}>
              {result.message}
            </p>
          )}
          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving && <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />}
              Save settings
            </button>
            {dirty && <span className="text-sm text-amber-700">Not saved yet</span>}
          </div>
        </div>
      </form>
    </div>
  )
}
