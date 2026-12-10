import type { Incident, Point, Squad, Tier } from './city'

export type IncidentStatus = 'en_route' | 'on_scene' | 'extracted'

/** The map is 100 units wide; Seoul is roughly 35 km across. */
export const KM_PER_UNIT = 0.35
/** How long a squad stays with the client before extraction. */
export const ON_SCENE_SECONDS = 12

const SCRAMBLE_SECONDS: Record<Tier, number> = { platinum: 3, gold: 5, silver: 8 }
const SECONDS_PER_KM: Record<Tier, number> = { platinum: 0.7, gold: 1, silver: 1.4 }

export const LOADOUTS = [
  'Medkit, sidearms',
  'Trauma kit, SMGs, recon drone',
  'Surgical pod, rifles, heavy armour, gunship cover',
] as const

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

export function distanceKm(a: Point, b: Point): number {
  return round1(Math.hypot(a.x - b.x, a.y - b.y) * KM_PER_UNIT)
}

export function etaSeconds(km: number, tier: Tier): number {
  return Math.max(1, Math.round(SCRAMBLE_SECONDS[tier] + km * SECONDS_PER_KM[tier]))
}

/** Injury severity (1-3) plus district danger (0-2), kept between 1 and 5. */
export function threatLevel(severity: number, danger: number): number {
  return Math.min(5, Math.max(1, Math.round(severity + danger)))
}

export function squadSize(threat: number, tier: Tier): number {
  return 2 + threat + (tier === 'platinum' ? 2 : 0)
}

export function loadoutFor(threat: number): string {
  if (threat <= 2) return LOADOUTS[0]
  if (threat === 3) return LOADOUTS[1]
  return LOADOUTS[2]
}

/** Nearest free squad; if every squad is busy, the nearest one overall. */
export function pickSquad(point: Point, squads: Squad[], busyIds: Set<number>): Squad {
  const free = squads.filter((squad) => !busyIds.has(squad.id))
  const pool = free.length > 0 ? free : squads
  return pool.reduce((best, squad) =>
    Math.hypot(squad.x - point.x, squad.y - point.y) < Math.hypot(best.x - point.x, best.y - point.y)
      ? squad
      : best,
  )
}

export interface DispatchRequest extends Point {
  tier: Tier
  severity: number
  danger: number
}

export interface DispatchPlan {
  squad_id: number
  distance_km: number
  eta_seconds: number
  threat: number
  squad_size: number
  loadout: string
}

export function planDispatch(request: DispatchRequest, squads: Squad[], busyIds: Set<number>): DispatchPlan {
  const squad = pickSquad(request, squads, busyIds)
  const km = distanceKm(squad, request)
  const threat = threatLevel(request.severity, request.danger)
  return {
    squad_id: squad.id,
    distance_km: km,
    eta_seconds: etaSeconds(km, request.tier),
    threat,
    squad_size: squadSize(threat, request.tier),
    loadout: loadoutFor(threat),
  }
}

export function statusAt(incident: Incident, nowMs: number): IncidentStatus {
  const elapsed = (nowMs - Date.parse(incident.created_at)) / 1000
  if (elapsed < incident.eta_seconds) return 'en_route'
  if (elapsed < incident.eta_seconds + ON_SCENE_SECONDS) return 'on_scene'
  return 'extracted'
}

/** Seconds until the squad arrives; 0 once it is on scene. */
export function secondsToArrival(incident: Incident, nowMs: number): number {
  const elapsed = (nowMs - Date.parse(incident.created_at)) / 1000
  return Math.max(0, Math.ceil(incident.eta_seconds - elapsed))
}

export function busySquadIds(incidents: Incident[], nowMs: number): Set<number> {
  return new Set(
    incidents.filter((incident) => statusAt(incident, nowMs) !== 'extracted').map((incident) => incident.squad_id),
  )
}
