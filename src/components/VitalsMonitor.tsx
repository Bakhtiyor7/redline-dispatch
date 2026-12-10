import type { Incident } from '../lib/city'
import type { IncidentStatus } from '../lib/dispatch'
import { ON_SCENE_SECONDS, statusAt } from '../lib/dispatch'

const RED = '#ff2d4a'
const AMBER = '#ffb020'
const EMERALD = '#34d399'

const ANIM = 'redline-vitals-ecg-scroll'

/** One beat is 50 units wide; 4 beats fill the visible window, the path holds 8. */
const BEAT_W = 50
const BEATS_VISIBLE = 4
const VIEW_W = BEAT_W * BEATS_VISIBLE
const VIEW_H = 60
const BASE_Y = 32

interface Look {
  color: string
  seconds: number
  caption: string
}

const LOOKS: Record<IncidentStatus, Look> = {
  en_route: { color: RED, seconds: 1.1, caption: 'CRITICAL — SQUAD INBOUND' },
  on_scene: { color: AMBER, seconds: 2.2, caption: 'STABILISING' },
  extracted: { color: EMERALD, seconds: 3.6, caption: 'STABLE — EXTRACTED' },
}

/** FNV-1a, unsigned 32-bit. */
function hash(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function beat(x: number, amp: number): string {
  const y = BASE_Y
  return [
    `L ${x + 8} ${y}`,
    `Q ${x + 11} ${y - 5} ${x + 14} ${y}`,
    `L ${x + 18} ${y}`,
    `L ${x + 20} ${y + 4}`,
    `L ${x + 23} ${y - amp}`,
    `L ${x + 26} ${y + 7}`,
    `L ${x + 28} ${y}`,
    `L ${x + 33} ${y}`,
    `Q ${x + 37} ${y - 8} ${x + 41} ${y}`,
    `L ${x + BEAT_W} ${y}`,
  ].join(' ')
}

/** 8 beats; the second half repeats the first so a -50% shift loops seamlessly. */
function tracePath(status: IncidentStatus, seed: number): string {
  const amps: number[] = []
  for (let i = 0; i < BEATS_VISIBLE; i++) {
    amps.push(status === 'en_route' ? 16 + ((seed >>> (i * 3)) % 9) : 24)
  }
  let d = `M 0 ${BASE_Y}`
  for (let i = 0; i < BEATS_VISIBLE * 2; i++) {
    d += ' ' + beat(i * BEAT_W, amps[i % BEATS_VISIBLE])
  }
  return d
}

interface Vitals {
  hr: number
  spo2: number
  sys: number
  dia: number
}

function computeVitals(incident: Incident, now: number, status: IncidentStatus, seed: number): Vitals {
  const severity = clamp((incident.threat - 1) / 4, 0, 1)
  const elapsed = (now - Date.parse(incident.created_at)) / 1000
  const eta = Math.max(1, incident.eta_seconds)

  const healthy: Vitals = {
    hr: 68 + (seed % 11),
    spo2: 97 + ((seed >>> 5) % 3),
    sys: 116 + ((seed >>> 9) % 5),
    dia: 75 + ((seed >>> 13) % 3),
  }
  if (status === 'extracted') return healthy

  const sec = Math.floor(now / 1000)
  const j = (salt: string) => (hash(`${incident.id}:${sec}:${salt}`) % 5) - 2

  const critical = (progress: number): Vitals => ({
    hr: 125 + severity * 28 + ((seed >>> 3) % 8) + progress * 4,
    spo2: 91 - severity * 4 - ((seed >>> 7) % 2) - progress * 4,
    sys: 96 - severity * 16 - ((seed >>> 11) % 6) - progress * 4,
    dia: 60 - severity * 10 - ((seed >>> 15) % 4) - progress * 3,
  })

  let v: Vitals
  let jitterScale = 1
  if (status === 'en_route') {
    v = critical(clamp(elapsed / eta, 0, 1))
  } else {
    const q = clamp((elapsed - eta) / ON_SCENE_SECONDS, 0, 1)
    const from = critical(1)
    v = {
      hr: lerp(from.hr, healthy.hr, q),
      spo2: lerp(from.spo2, healthy.spo2, q),
      sys: lerp(from.sys, healthy.sys, q),
      dia: lerp(from.dia, healthy.dia, q),
    }
    jitterScale = 1 - q
  }

  return {
    hr: Math.round(clamp(v.hr + j('hr') * jitterScale, 40, 165)),
    spo2: Math.round(clamp(v.spo2 + j('spo2') * jitterScale * 0.5, 82, 99)),
    sys: Math.round(v.sys + j('sys') * jitterScale),
    dia: Math.round(v.dia + j('dia') * jitterScale),
  }
}

function hrColor(hr: number): string {
  if (hr > 110) return RED
  if (hr > 90) return AMBER
  return EMERALD
}

function spo2Color(spo2: number): string {
  if (spo2 < 90) return RED
  if (spo2 < 95) return AMBER
  return EMERALD
}

function bpColor(sys: number): string {
  if (sys < 95) return RED
  if (sys < 110) return AMBER
  return EMERALD
}

function Readout({ label, value, unit, color }: { label: string; value: string; unit: string; color: string }) {
  return (
    <div className="flex items-baseline justify-between gap-1.5 leading-none">
      <span className="text-[8px] tracking-[0.15em] text-white/40">{label}</span>
      <span className="text-[13px] font-bold tabular-nums" style={{ color, textShadow: `0 0 6px ${color}88` }}>
        {value}
        <span className="ml-0.5 text-[7px] font-normal text-white/35">{unit}</span>
      </span>
    </div>
  )
}

export default function VitalsMonitor({ incident, now }: { incident: Incident; now: number }) {
  const status = statusAt(incident, now)
  const look = LOOKS[status]
  const seed = hash(`${incident.id}|${incident.threat}`)
  const vitals = computeVitals(incident, now, status, seed)
  const d = tracePath(status, seed)

  return (
    <div className="flex h-[68px] w-full min-w-0 items-stretch gap-3">
      <style>{`@keyframes ${ANIM} { from { transform: translateX(0); } to { transform: translateX(-50%); } }`}</style>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div
          className="truncate text-[9px] leading-none tracking-[0.2em]"
          style={{ color: look.color }}
          aria-live="polite"
        >
          {status === 'en_route' ? <span className="animate-pulse">● </span> : '● '}
          {look.caption}
        </div>
        <div
          className="relative min-h-0 flex-1 overflow-hidden rounded-sm"
          style={{
            backgroundColor: 'rgba(255,255,255,0.015)',
            backgroundImage:
              'linear-gradient(rgba(34,229,255,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(34,229,255,0.07) 1px, transparent 1px)',
            backgroundSize: '10px 10px',
          }}
          aria-hidden="true"
        >
          <svg
            viewBox={`0 0 ${VIEW_W * 2} ${VIEW_H}`}
            preserveAspectRatio="none"
            className="absolute inset-y-0 left-0 h-full"
            style={{
              width: '200%',
              animation: `${ANIM} ${look.seconds}s linear infinite`,
              filter: `drop-shadow(0 0 3px ${look.color}) drop-shadow(0 0 1px ${look.color})`,
            }}
          >
            <path
              d={d}
              fill="none"
              stroke={look.color}
              strokeWidth={1.6}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <div
            className="pointer-events-none absolute inset-y-0 right-0 w-6"
            style={{ background: 'linear-gradient(90deg, transparent, #05070a)' }}
          />
        </div>
      </div>

      <div className="flex w-[84px] shrink-0 flex-col justify-between py-0.5">
        <Readout label="HR" value={String(vitals.hr)} unit="bpm" color={hrColor(vitals.hr)} />
        <Readout label="SpO₂" value={String(vitals.spo2)} unit="%" color={spo2Color(vitals.spo2)} />
        <Readout label="BP" value={`${vitals.sys}/${vitals.dia}`} unit="" color={bpColor(vitals.sys)} />
      </div>
    </div>
  )
}
