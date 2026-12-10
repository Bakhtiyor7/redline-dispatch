import { createClient } from '@supabase/supabase-js'
import type { Incident, NewIncident } from './city'

const url = import.meta.env.VITE_SUPABASE_URL as string
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string

export const supabase = createClient(url, key, {
  auth: { persistSession: false },
  realtime: { params: { eventsPerSecond: 20 } },
})

// numeric columns can arrive as strings; normalise them once here.
function toIncident(row: Record<string, unknown>): Incident {
  return {
    ...(row as unknown as Incident),
    x: Number(row.x),
    y: Number(row.y),
    threat: Number(row.threat),
    squad_id: Number(row.squad_id),
    distance_km: Number(row.distance_km),
    eta_seconds: Number(row.eta_seconds),
    squad_size: Number(row.squad_size),
  }
}

export async function loadRecentIncidents(limit = 40): Promise<Incident[]> {
  const { data, error } = await supabase
    .from('incidents')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data ?? []).map(toIncident)
}

export async function countIncidents(): Promise<number> {
  const { count, error } = await supabase.from('incidents').select('id', { count: 'exact', head: true })
  if (error) throw error
  return count ?? 0
}

export async function reportIncident(incident: NewIncident): Promise<Incident> {
  const { data, error } = await supabase.from('incidents').insert(incident).select().single()
  if (error) throw error
  return toIncident(data)
}

/** Calls `onInsert` for every new incident on any device. Returns an unsubscribe function. */
export function subscribeToIncidents(
  onInsert: (incident: Incident) => void,
  onStatus?: (connected: boolean) => void,
): () => void {
  const channel = supabase
    .channel('incidents-feed')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'incidents' }, (payload) =>
      onInsert(toIncident(payload.new)),
    )
    .subscribe((status) => onStatus?.(status === 'SUBSCRIBED'))
  return () => {
    void supabase.removeChannel(channel)
  }
}

/** Counts how many screens have the board open right now (Supabase Presence). */
export function trackOperators(onCount: (count: number) => void): () => void {
  const key = `op-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`
  const channel = supabase.channel('operators', { config: { presence: { key } } })
  channel
    .on('presence', { event: 'sync' }, () => onCount(Object.keys(channel.presenceState()).length))
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') void channel.track({ joined_at: Date.now() })
    })
  return () => {
    void supabase.removeChannel(channel)
  }
}
