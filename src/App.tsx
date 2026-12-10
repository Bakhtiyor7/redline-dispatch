import { QRCodeSVG } from 'qrcode.react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import CityMap from './components/CityMap'
import IncidentFeed from './components/IncidentFeed'
import { DistrictHeat, RadioLog, SquadRoster } from './components/OpsPanels'
import ReportPanel from './components/ReportPanel'
import StatsBar from './components/StatsBar'
import VitalsMonitor from './components/VitalsMonitor'
import type { Incident, Tier } from './lib/city'
import { INJURIES, SQUADS, TIERS, injuryById, makeCallsign, randomDistrict, randomPointIn } from './lib/city'
import { busySquadIds, planDispatch, radioLog, statusAt } from './lib/dispatch'
import {
  countIncidents,
  loadRecentIncidents,
  reportIncident,
  subscribeToIncidents,
  trackOperators,
} from './lib/supabase'

const MAX_KEPT = 60
const QUIET_SECONDS = 18

export default function App() {
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [total, setTotal] = useState(0)
  const [connected, setConnected] = useState(false)
  const [mineId, setMineId] = useState<string | null>(null)
  const [operators, setOperators] = useState(1)
  const [now, setNow] = useState(() => Date.now())

  // Difference between the database clock and this device's clock, so every
  // screen animates the same incident at the same moment.
  const clockOffset = useRef(0)
  const seen = useRef(new Set<string>())
  const latest = useRef<Incident[]>([])
  const mapRef = useRef<HTMLElement>(null)
  latest.current = incidents

  const addLive = useCallback((incident: Incident) => {
    if (seen.current.has(incident.id)) return
    seen.current.add(incident.id)
    clockOffset.current = Date.parse(incident.created_at) - Date.now()
    setIncidents((previous) => [incident, ...previous].slice(0, MAX_KEPT))
    setTotal((count) => count + 1)
  }, [])

  useEffect(() => {
    let cancelled = false
    loadRecentIncidents()
      .then((rows) => {
        if (cancelled) return
        const fresh = rows.filter((row) => !seen.current.has(row.id))
        fresh.forEach((row) => seen.current.add(row.id))
        setIncidents((previous) =>
          [...previous, ...fresh]
            .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
            .slice(0, MAX_KEPT),
        )
      })
      .catch(() => undefined)
    countIncidents()
      .then((count) => {
        if (!cancelled) setTotal((current) => Math.max(current, count))
      })
      .catch(() => undefined)
    const unsubscribe = subscribeToIncidents(addLive, setConnected)
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [addLive])

  useEffect(() => trackOperators(setOperators), [])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now() + clockOffset.current), 200)
    return () => window.clearInterval(timer)
  }, [])

  const report = useCallback(
    async (tier: Tier, injuryId: string, ambient = false) => {
      const injury = injuryById(injuryId) ?? INJURIES[0]
      const district = randomDistrict()
      const point = randomPointIn(district)
      const plan = planDispatch(
        { ...point, tier, severity: injury.severity, danger: district.danger },
        SQUADS,
        busySquadIds(latest.current, Date.now() + clockOffset.current),
      )
      const saved = await reportIncident({
        callsign: makeCallsign(),
        tier,
        injury: injury.id,
        district: district.id,
        x: point.x,
        y: point.y,
        ...plan,
      })
      addLive(saved)
      if (ambient) return
      setMineId(saved.id)
      // On a phone the map sits above the form: bring it back into view.
      if (window.innerWidth < 1024) mapRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    },
    [addLive],
  )

  const simulate = useCallback(
    (ambient = false) => {
      const tier = TIERS[Math.floor(Math.random() * TIERS.length)]
      const injury = INJURIES[Math.floor(Math.random() * INJURIES.length)]
      return report(tier, injury.id, ambient)
    },
    [report],
  )

  // Keep the big screen alive: when the city has been quiet for a while, a
  // wide (wall) display reports background incidents on its own.
  useEffect(() => {
    let quietLimit = QUIET_SECONDS + Math.random() * 10
    const timer = window.setInterval(() => {
      if (window.innerWidth < 1024 || document.visibilityState !== 'visible') return
      const newest = latest.current[0]
      const quietFor = newest
        ? (Date.now() + clockOffset.current - Date.parse(newest.created_at)) / 1000
        : Number.POSITIVE_INFINITY
      if (quietFor < quietLimit) return
      quietLimit = QUIET_SECONDS + Math.random() * 10
      simulate(true).catch(() => undefined)
    }, 4000)
    return () => window.clearInterval(timer)
  }, [simulate])

  const stats = useMemo(() => {
    const active = incidents.filter((incident) => statusAt(incident, now) !== 'extracted')
    const busy = new Set(active.map((incident) => incident.squad_id))
    const averageEta = incidents.length
      ? Math.round(incidents.reduce((sum, incident) => sum + incident.eta_seconds, 0) / incidents.length)
      : 0
    return { active: active.length, free: SQUADS.length - busy.size, averageEta }
  }, [incidents, now])

  const mine = incidents.find((incident) => incident.id === mineId) ?? null
  const radio = useMemo(() => radioLog(incidents, now, 9), [incidents, now])
  // The patient on the telemetry monitor: the newest one still in the field.
  const featured = incidents.find((incident) => statusAt(incident, now) !== 'extracted') ?? incidents[0] ?? null
  const pageUrl = typeof window === 'undefined' ? '' : window.location.origin + import.meta.env.BASE_URL

  return (
    <div className="scanlines mx-auto flex min-h-dvh max-w-[1800px] flex-col gap-3 p-3 lg:h-dvh lg:p-4">
      <header className="flex items-end justify-between gap-3 border-b border-red-500/40 pb-2">
        <div>
          <h1 className="text-3xl leading-none font-black tracking-[0.2em] text-[#ff2d4a] drop-shadow-[0_0_12px_#ff2d4a] lg:text-5xl">
            REDLINE
          </h1>
          <p className="mt-1 text-[10px] tracking-[0.3em] text-cyan-300/80 lg:text-xs">
            ARMED MEDICAL RESPONSE // SEOUL 2099
          </p>
        </div>
        <div className="flex items-center gap-2 text-[10px] tracking-widest lg:text-xs">
          <span
            className={`inline-block h-2 w-2 rounded-full ${connected ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'}`}
          />
          <span className={connected ? 'text-emerald-300' : 'text-amber-300'}>
            {connected ? 'LIVE UPLINK' : 'CONNECTING'}
          </span>
          <span className="text-cyan-200/70">
            · {operators} {operators === 1 ? 'OPERATOR' : 'OPERATORS'} ONLINE
          </span>
        </div>
      </header>

      <main className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="contents lg:flex lg:min-h-0 lg:flex-col lg:gap-3">
          <section ref={mapRef} className="panel relative order-1 aspect-[5/4] min-h-0 scroll-mt-2 lg:aspect-auto lg:flex-1">
            <CityMap incidents={incidents} now={now} />
            <div className="pointer-events-none absolute right-3 bottom-3 hidden flex-col items-center gap-1.5 lg:flex">
              <div className="rounded bg-white p-1.5">
                <QRCodeSVG value={pageUrl} size={104} />
              </div>
              <p className="text-center text-[10px] leading-tight tracking-[0.2em] text-cyan-200">
                GOT HURT?
                <br />
                SCAN FOR A SQUAD
              </p>
            </div>
          </section>
          <div className="order-3 grid grid-cols-1 gap-3 lg:h-[218px] lg:grid-cols-3">
            <SquadRoster incidents={incidents} now={now} />
            <RadioLog lines={radio} />
            <div className="panel flex min-h-0 flex-col gap-2 p-3">
              <h2 className="text-[10px] font-bold tracking-[0.25em] text-cyan-300">
                PATIENT TELEMETRY{featured ? ` · ${featured.callsign}` : ''}
              </h2>
              {featured ? (
                <VitalsMonitor incident={featured} now={now} />
              ) : (
                <p className="text-[11px] text-cyan-100/40">No patient on the monitor.</p>
              )}
              <h2 className="text-[10px] font-bold tracking-[0.25em] text-cyan-300">HOTTEST DISTRICTS</h2>
              <DistrictHeat incidents={incidents} />
            </div>
          </div>
        </div>

        <aside className="order-2 flex min-h-0 flex-col gap-3">
          <ReportPanel onReport={report} onSimulate={() => simulate()} mine={mine} now={now} />
          <StatsBar active={stats.active} total={total} averageEta={stats.averageEta} free={stats.free} />
          <IncidentFeed incidents={incidents} now={now} mineId={mineId} />
        </aside>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-2 text-[10px] tracking-widest text-cyan-100/40">
        <span>BUILT IN 90 MINUTES AT SUPABASE BUILDER DAY SEOUL · POSTGRES + REALTIME</span>
        <a
          className="text-cyan-300/70 underline-offset-2 hover:underline"
          href="https://github.com/Bakhtiyor7/redline-dispatch"
          target="_blank"
          rel="noreferrer"
        >
          SOURCE
        </a>
      </footer>
    </div>
  )
}
