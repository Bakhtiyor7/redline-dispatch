export type Tier = 'platinum' | 'gold' | 'silver'

export interface Point {
  x: number
  y: number
}

/** A district on the 100 x 100 map grid (y grows downward). */
export interface District extends Point {
  id: string
  name: string
  r: number
  /** 0 = calm, 2 = hostile */
  danger: number
}

export interface Squad extends Point {
  id: number
  name: string
}

export interface Injury {
  id: string
  label: string
  /** 1 = minor, 3 = critical */
  severity: number
}

/** A row of the `incidents` table. */
export interface Incident {
  id: string
  created_at: string
  callsign: string
  tier: Tier
  injury: string
  district: string
  x: number
  y: number
  threat: number
  squad_id: number
  distance_km: number
  eta_seconds: number
  squad_size: number
  loadout: string
}

export type NewIncident = Omit<Incident, 'id' | 'created_at'>

export const TIERS: Tier[] = ['platinum', 'gold', 'silver']

export const DISTRICTS: District[] = [
  { id: 'hongdae', name: 'HONGDAE', x: 22, y: 34, r: 9, danger: 1 },
  { id: 'jongno', name: 'JONGNO', x: 50, y: 20, r: 9, danger: 0 },
  { id: 'itaewon', name: 'ITAEWON', x: 55, y: 42, r: 7, danger: 2 },
  { id: 'yeouido', name: 'YEOUIDO', x: 30, y: 62, r: 7, danger: 0 },
  { id: 'gangnam', name: 'GANGNAM', x: 62, y: 74, r: 10, danger: 1 },
  { id: 'jamsil', name: 'JAMSIL', x: 85, y: 64, r: 8, danger: 2 },
]

export const SQUADS: Squad[] = [
  { id: 1, name: 'RL-1 HAETAE', x: 9, y: 14 },
  { id: 2, name: 'RL-2 KUMIHO', x: 80, y: 20 },
  { id: 3, name: 'RL-3 DOKKAEBI', x: 42, y: 52 },
  { id: 4, name: 'RL-4 IMUGI', x: 14, y: 84 },
  { id: 5, name: 'RL-5 BULGAE', x: 90, y: 88 },
]

export const INJURIES: Injury[] = [
  { id: 'gunshot', label: 'Gunshot wound', severity: 3 },
  { id: 'blade', label: 'Mono-blade laceration', severity: 3 },
  { id: 'cyberware', label: 'Cyberware malfunction', severity: 2 },
  { id: 'crash', label: 'AV crash', severity: 2 },
  { id: 'burnout', label: 'Neural burnout', severity: 1 },
  { id: 'caffeine', label: 'Caffeine overdose (hackathon)', severity: 1 },
]

const ADJECTIVES = ['CHROME', 'NEON', 'GHOST', 'STATIC', 'VELVET', 'RUST', 'ZERO', 'HOLLOW', 'COBALT', 'SILENT']
const NOUNS = ['FOX', 'TIGER', 'MAGPIE', 'CRANE', 'VIPER', 'MOTH', 'HERON', 'WOLF', 'LYNX', 'RAVEN']

function pick<T>(items: T[], rand: () => number): T {
  return items[Math.floor(rand() * items.length)]
}

export function makeCallsign(rand: () => number = Math.random): string {
  const n = String(Math.floor(rand() * 90) + 10)
  return `${pick(ADJECTIVES, rand)}-${pick(NOUNS, rand)}-${n}`
}

export function randomDistrict(rand: () => number = Math.random): District {
  return pick(DISTRICTS, rand)
}

export function randomPointIn(district: District, rand: () => number = Math.random): Point {
  const angle = rand() * Math.PI * 2
  const radius = Math.sqrt(rand()) * district.r * 0.85
  return {
    x: Math.round((district.x + Math.cos(angle) * radius) * 10) / 10,
    y: Math.round((district.y + Math.sin(angle) * radius) * 10) / 10,
  }
}

export function injuryById(id: string): Injury | undefined {
  return INJURIES.find((injury) => injury.id === id)
}

export function districtById(id: string): District | undefined {
  return DISTRICTS.find((district) => district.id === id)
}

export function squadById(id: number): Squad | undefined {
  return SQUADS.find((squad) => squad.id === id)
}
