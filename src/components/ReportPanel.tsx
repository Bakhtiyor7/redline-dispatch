import { useState } from 'react'
import type { Incident, Tier } from '../lib/city'
import { INJURIES, TIERS, squadById } from '../lib/city'
import { formatWon, invoiceFor, secondsToArrival, statusAt } from '../lib/dispatch'
import VitalsMonitor from './VitalsMonitor'

const REPORT_COOLDOWN_MS = 10_000
const SIMULATE_COOLDOWN_MS = 3_000

const TIER_STYLE: Record<Tier, string> = {
  platinum: 'border-slate-200 text-slate-100 bg-slate-200/10',
  gold: 'border-amber-400 text-amber-300 bg-amber-400/10',
  silver: 'border-zinc-500 text-zinc-300 bg-zinc-500/10',
}

interface Props {
  onReport: (tier: Tier, injuryId: string) => Promise<void>
  onSimulate: () => Promise<void>
  mine: Incident | null
  now: number
}

export default function ReportPanel({ onReport, onSimulate, mine, now }: Props) {
  const [tier, setTier] = useState<Tier>('gold')
  const [injuryId, setInjuryId] = useState(INJURIES[0].id)
  const [lockedUntil, setLockedUntil] = useState(0)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const waitSeconds = Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000))
  const locked = sending || waitSeconds > 0

  async function send(action: () => Promise<void>, cooldownMs: number) {
    if (locked) return
    setSending(true)
    setError(null)
    try {
      await action()
      setLockedUntil(Date.now() + cooldownMs)
    } catch {
      setError('Uplink failed. Try again.')
    } finally {
      setSending(false)
    }
  }

  const status = mine ? statusAt(mine, now) : null

  return (
    <div className="panel flex shrink-0 flex-col gap-3 p-3">
      <h2 className="text-xs font-bold tracking-[0.25em] text-red-300">REPORT AN INJURY</h2>

      <div className="grid grid-cols-2 gap-1.5">
        {INJURIES.map((injury) => (
          <button
            key={injury.id}
            type="button"
            onClick={() => setInjuryId(injury.id)}
            className={`rounded border px-2 py-2 text-left text-[11px] leading-tight transition ${
              injuryId === injury.id
                ? 'border-[#ff2d4a] bg-[#ff2d4a]/20 text-white'
                : 'border-cyan-500/25 text-cyan-100/70 hover:border-cyan-400/60'
            }`}
          >
            {injury.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {TIERS.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => setTier(option)}
            className={`rounded border px-2 py-1.5 text-[11px] font-bold tracking-widest uppercase transition ${
              tier === option ? TIER_STYLE[option] : 'border-cyan-500/25 text-cyan-100/50'
            }`}
          >
            {option}
          </button>
        ))}
      </div>

      <button
        type="button"
        disabled={locked}
        onClick={() => send(() => onReport(tier, injuryId), REPORT_COOLDOWN_MS)}
        className="rounded bg-[#ff2d4a] px-3 py-3 text-sm font-black tracking-[0.25em] text-black shadow-[0_0_24px_#ff2d4a80] transition active:scale-[0.98] disabled:opacity-40 disabled:shadow-none"
      >
        {sending ? 'TRANSMITTING…' : waitSeconds > 0 ? `SQUAD BUSY · ${waitSeconds}s` : 'I’M HURT — SEND A SQUAD'}
      </button>

      <button
        type="button"
        disabled={locked}
        onClick={() => send(onSimulate, SIMULATE_COOLDOWN_MS)}
        className="rounded border border-cyan-500/30 px-3 py-1.5 text-[11px] tracking-widest text-cyan-200/70 transition hover:border-cyan-400 disabled:opacity-40"
      >
        SIMULATE RANDOM INCIDENT
      </button>

      {error && <p className="text-[11px] text-red-400">{error}</p>}

      {mine && status && (
        <div className="rounded border border-emerald-400/40 bg-emerald-400/5 p-2 text-[11px] leading-relaxed text-emerald-100">
          <p className="font-bold tracking-widest text-emerald-300">
            YOU ARE {mine.callsign}
            {' · '}
            {status === 'en_route' && `ETA ${secondsToArrival(mine, now)}s`}
            {status === 'on_scene' && 'SQUAD ON SCENE'}
            {status === 'extracted' && 'EXTRACTED. YOU’LL LIVE.'}
          </p>
          <p>
            {squadById(mine.squad_id)?.name} · {mine.distance_km} km · squad of {mine.squad_size} · threat {mine.threat}/5
          </p>
          <p className="text-emerald-200/70">{mine.loadout}</p>
          <div className="mt-1.5 lg:hidden">
            <VitalsMonitor incident={mine} now={now} />
          </div>
          {status === 'extracted' && (
            <p className="mt-1.5 border-t border-emerald-400/30 pt-1.5 text-amber-200">
              <span className="font-bold">INVOICE {formatWon(invoiceFor(mine).amount)}</span>
              <br />
              {invoiceFor(mine).terms}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
