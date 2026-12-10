import type { Incident, Tier } from '../lib/city'
import { districtById, injuryById, squadById } from '../lib/city'
import { secondsToArrival, statusAt } from '../lib/dispatch'

const TIER_TEXT: Record<Tier, string> = {
  platinum: 'text-slate-100 border-slate-200',
  gold: 'text-amber-300 border-amber-400',
  silver: 'text-zinc-400 border-zinc-500',
}

interface Props {
  incidents: Incident[]
  now: number
  mineId: string | null
}

export default function IncidentFeed({ incidents, now, mineId }: Props) {
  return (
    <div className="panel flex min-h-[9rem] flex-1 flex-col p-3">
      <h2 className="mb-2 text-xs font-bold tracking-[0.25em] text-cyan-300">LIVE INCIDENTS</h2>
      {incidents.length === 0 && (
        <p className="text-[11px] text-cyan-100/50">No one is hurt yet. Be the first.</p>
      )}
      <ul className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
        {incidents.slice(0, 14).map((incident) => {
          const status = statusAt(incident, now)
          return (
            <li
              key={incident.id}
              className={`feed-in rounded border p-2 text-[11px] leading-snug ${
                incident.id === mineId ? 'border-emerald-400/60 bg-emerald-400/5' : 'border-cyan-500/20 bg-cyan-400/[0.03]'
              } ${status === 'extracted' ? 'opacity-50' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white">{incident.callsign}</span>
                <span className={`rounded border px-1 text-[9px] tracking-widest uppercase ${TIER_TEXT[incident.tier]}`}>
                  {incident.tier}
                </span>
                <span
                  className={`ml-auto font-bold tracking-widest ${
                    status === 'en_route'
                      ? 'text-[#ff2d4a]'
                      : status === 'on_scene'
                        ? 'text-emerald-300'
                        : 'text-cyan-100/50'
                  }`}
                >
                  {status === 'en_route' && `ETA ${secondsToArrival(incident, now)}s`}
                  {status === 'on_scene' && 'ON SCENE'}
                  {status === 'extracted' && 'EXTRACTED'}
                </span>
              </div>
              <p className="text-cyan-100/80">
                {injuryById(incident.injury)?.label ?? incident.injury} · {districtById(incident.district)?.name}
              </p>
              <p className="text-cyan-100/55">
                {squadById(incident.squad_id)?.name} · {incident.distance_km} km · squad of {incident.squad_size} ·{' '}
                <span className="text-[#ff2d4a]">{'▮'.repeat(incident.threat)}</span>
                <span className="text-cyan-100/20">{'▮'.repeat(5 - incident.threat)}</span>
              </p>
              <p className="text-cyan-100/40">{incident.loadout}</p>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
