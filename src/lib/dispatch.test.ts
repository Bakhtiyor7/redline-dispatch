import { describe, expect, it } from 'vitest'
import type { Incident, Squad } from './city'
import {
  busySquadIds,
  distanceKm,
  etaSeconds,
  invoiceFor,
  loadoutFor,
  pickSquad,
  planDispatch,
  radioLog,
  squadSize,
  statusAt,
  threatLevel,
} from './dispatch'

const squads: Squad[] = [
  { id: 1, name: 'near', x: 10, y: 10 },
  { id: 2, name: 'far', x: 90, y: 90 },
]

function incident(overrides: Partial<Incident> = {}): Incident {
  return {
    id: 'a',
    created_at: new Date(0).toISOString(),
    callsign: 'CHROME-FOX-42',
    tier: 'gold',
    injury: 'gunshot',
    district: 'gangnam',
    x: 12,
    y: 12,
    threat: 3,
    squad_id: 1,
    distance_km: 1,
    eta_seconds: 10,
    squad_size: 5,
    loadout: 'x',
    ...overrides,
  }
}

describe('dispatch rules', () => {
  it('sends the nearest free squad', () => {
    expect(pickSquad({ x: 12, y: 12 }, squads, new Set()).id).toBe(1)
  })

  it('skips a busy squad when another one is free', () => {
    expect(pickSquad({ x: 12, y: 12 }, squads, new Set([1])).id).toBe(2)
  })

  it('falls back to the nearest squad when every squad is busy', () => {
    expect(pickSquad({ x: 12, y: 12 }, squads, new Set([1, 2])).id).toBe(1)
  })

  it('takes longer to reach a client who is further away', () => {
    const near = distanceKm({ x: 10, y: 10 }, { x: 12, y: 12 })
    const far = distanceKm({ x: 10, y: 10 }, { x: 60, y: 60 })
    expect(far).toBeGreaterThan(near)
    expect(etaSeconds(far, 'gold')).toBeGreaterThan(etaSeconds(near, 'gold'))
  })

  it('reaches a platinum client sooner than a silver client at the same distance', () => {
    expect(etaSeconds(10, 'platinum')).toBeLessThan(etaSeconds(10, 'silver'))
  })

  it('keeps the threat level between 1 and 5', () => {
    expect(threatLevel(0, 0)).toBe(1)
    expect(threatLevel(3, 2)).toBe(5)
    expect(threatLevel(9, 9)).toBe(5)
  })

  it('sends a bigger, heavier squad as the threat rises', () => {
    expect(squadSize(5, 'gold')).toBeGreaterThan(squadSize(1, 'gold'))
    expect(squadSize(3, 'platinum')).toBeGreaterThan(squadSize(3, 'gold'))
    expect(loadoutFor(1)).not.toBe(loadoutFor(3))
    expect(loadoutFor(3)).not.toBe(loadoutFor(5))
  })

  it('moves an incident from en route to on scene to extracted over time', () => {
    const row = incident({ eta_seconds: 10 })
    expect(statusAt(row, 5_000)).toBe('en_route')
    expect(statusAt(row, 11_000)).toBe('on_scene')
    expect(statusAt(row, 60_000)).toBe('extracted')
  })

  it('treats a squad as busy until its client is extracted', () => {
    const row = incident({ eta_seconds: 10, squad_id: 2 })
    expect(busySquadIds([row], 5_000).has(2)).toBe(true)
    expect(busySquadIds([row], 60_000).has(2)).toBe(false)
  })

  it('plans a full dispatch for a new incident', () => {
    const plan = planDispatch(
      { x: 12, y: 12, tier: 'platinum', severity: 3, danger: 2 },
      squads,
      new Set(),
    )
    expect(plan.squad_id).toBe(1)
    expect(plan.threat).toBe(5)
    expect(plan.distance_km).toBeGreaterThan(0)
    expect(plan.eta_seconds).toBeGreaterThan(0)
    expect(plan.squad_size).toBe(squadSize(5, 'platinum'))
    expect(plan.loadout).toBe(loadoutFor(5))
  })
})

describe('after the job', () => {
  it('bills more for a bigger, more dangerous job', () => {
    const small = invoiceFor(incident({ threat: 1, squad_size: 3, distance_km: 2 }))
    const big = invoiceFor(incident({ threat: 5, squad_size: 9, distance_km: 20 }))
    expect(big.amount).toBeGreaterThan(small.amount)
    expect(small.amount).toBeGreaterThan(0)
  })

  it('gives each client tier its own payment terms', () => {
    const terms = (['platinum', 'gold', 'silver'] as const).map((tier) => invoiceFor(incident({ tier })).terms)
    expect(new Set(terms).size).toBe(3)
  })

  it('logs the dispatch first, then arrival, then extraction, newest first', () => {
    const row = incident({ eta_seconds: 10 })
    expect(radioLog([row], 5_000).map((line) => line.kind)).toEqual(['dispatch'])
    expect(radioLog([row], 11_000).map((line) => line.kind)).toEqual(['arrival', 'dispatch'])
    expect(radioLog([row], 60_000).map((line) => line.kind)[0]).toBe('extraction')
  })

  it('reports a firefight only on high-threat jobs', () => {
    const calm = radioLog([incident({ threat: 2, eta_seconds: 10 })], 60_000).map((line) => line.kind)
    const hot = radioLog([incident({ threat: 5, eta_seconds: 10 })], 60_000).map((line) => line.kind)
    expect(calm).not.toContain('contact')
    expect(hot).toContain('contact')
  })
})
