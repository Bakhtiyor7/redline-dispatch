import type { Incident } from '../lib/city'
import { DISTRICTS, SQUADS } from '../lib/city'
import type { RadioKind, RadioLine } from '../lib/dispatch'
import { secondsToArrival, statusAt } from '../lib/dispatch'

function PanelTitle({ children }: { children: string }) {
  return <h2 className="mb-1.5 text-[10px] font-bold tracking-[0.25em] text-cyan-300">{children}</h2>
}

export function SquadRoster({ incidents, now }: { incidents: Incident[]; now: number }) {
  return (
    <div className="panel flex min-h-0 flex-col p-3">
      <PanelTitle>SQUAD ROSTER</PanelTitle>
      <ul className="flex flex-1 flex-col justify-between gap-1 text-[11px]">
        {SQUADS.map((squad) => {
          const jobs = incidents.filter((incident) => incident.squad_id === squad.id)
          const job = jobs.find((incident) => statusAt(incident, now) !== 'extracted')
          const status = job ? statusAt(job, now) : null
          return (
            <li key={squad.id} className="flex items-center gap-2">
              <span
                className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                  status === 'en_route'
                    ? 'animate-pulse bg-[#ff2d4a]'
                    : status === 'on_scene'
                      ? 'bg-amber-300'
                      : 'bg-emerald-400'
                }`}
              />
              <span className="w-28 shrink-0 truncate font-bold text-cyan-100">{squad.name}</span>
              <span
                className={`min-w-0 flex-1 truncate ${
                  status === 'en_route' ? 'text-[#ff2d4a]' : status === 'on_scene' ? 'text-amber-300' : 'text-emerald-300/70'
                }`}
              >
                {job && status === 'en_route' && `→ ${job.callsign} · ${secondsToArrival(job, now)}s`}
                {job && status === 'on_scene' && `ON SCENE · ${job.callsign}`}
                {!job && 'STANDBY'}
              </span>
              <span className="shrink-0 text-cyan-100/40 tabular-nums">{jobs.length} runs</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const RADIO_TONE: Record<RadioKind, string> = {
  dispatch: 'text-[#ff6b80]',
  arrival: 'text-amber-200',
  contact: 'text-[#ff2d4a] font-bold',
  extraction: 'text-emerald-300',
}

function clock(at: number): string {
  return new Date(at).toLocaleTimeString('en-GB', { hour12: false })
}

export function RadioLog({ lines }: { lines: RadioLine[] }) {
  return (
    <div className="panel flex min-h-0 flex-col p-3">
      <PanelTitle>RADIO LOG</PanelTitle>
      {lines.length === 0 && <p className="text-[11px] text-cyan-100/40">Channel quiet.</p>}
      <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-hidden text-[10.5px] leading-snug">
        {lines.map((line) => (
          <li key={line.id} className="feed-in flex gap-2">
            <span className="shrink-0 text-cyan-100/35 tabular-nums">{clock(line.at)}</span>
            <span className={RADIO_TONE[line.kind]}>{line.text}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function DistrictHeat({ incidents }: { incidents: Incident[] }) {
  const rows = DISTRICTS.map((district) => ({
    district,
    count: incidents.filter((incident) => incident.district === district.id).length,
  })).sort((a, b) => b.count - a.count)
  const max = Math.max(1, rows[0]?.count ?? 1)
  return (
    <ul className="flex flex-col gap-1 text-[10px]">
      {rows.slice(0, 4).map(({ district, count }) => (
        <li key={district.id} className="flex items-center gap-2">
          <span className="w-16 shrink-0 tracking-widest text-cyan-100/70">{district.name}</span>
          <span className="h-1.5 flex-1 overflow-hidden rounded bg-cyan-400/10">
            <span
              className={`block h-full rounded transition-all duration-500 ${district.danger === 2 ? 'bg-[#ff2d4a]' : 'bg-cyan-400'}`}
              style={{ width: `${(count / max) * 100}%` }}
            />
          </span>
          <span className="w-5 shrink-0 text-right text-cyan-100/60 tabular-nums">{count}</span>
        </li>
      ))}
    </ul>
  )
}
