import type { CSSProperties } from 'react'
import type { Incident } from '../lib/city'
import { DISTRICTS, SQUADS, squadById } from '../lib/city'
import { ON_SCENE_SECONDS, statusAt } from '../lib/dispatch'
import type { IncidentStatus } from '../lib/dispatch'

const RED = '#ff2d4a'
const CYAN = '#22e5ff'
const AMBER = '#ffb020'
const ARRIVED = '#b6ffd9'
const FONT = 'ui-monospace, SFMono-Regular, Menlo, monospace'
const FADE_MS = 8000

const LABEL: CSSProperties = { pointerEvents: 'none', userSelect: 'none' }

const MAP_CSS = `
@keyframes rl-pulse {
  0% { transform: scale(0.4); opacity: 0.9; }
  100% { transform: scale(2.4); opacity: 0; }
}
.rl-pulse {
  transform-box: fill-box;
  transform-origin: center;
  animation: rl-pulse 1.6s ease-out infinite;
}
@media (prefers-reduced-motion: reduce) {
  .rl-pulse { animation: none; opacity: 0.4; }
}
`

/** Small deterministic PRNG so the street layout never changes between renders. */
function lcg(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

interface Street {
  x1: number
  y1: number
  x2: number
  y2: number
}

const STREETS: Street[] = (() => {
  const rand = lcg(2099)
  const out: Street[] = []
  for (let i = 0; i < 14; i++) {
    const horizontal = i % 2 === 0
    const a = 4 + rand() * 92
    const start = rand() * 40
    const len = 30 + rand() * 60
    const skew = (rand() - 0.5) * 16
    out.push(
      horizontal
        ? { x1: start, y1: a, x2: Math.min(100, start + len), y2: a + skew }
        : { x1: a, y1: start, x2: a + skew, y2: Math.min(100, start + len) },
    )
  }
  return out
})()

const GRID_LINES = Array.from({ length: 19 }, (_, i) => (i + 1) * 5)

const RIVER_PATH = 'M -5 49 C 12 47, 26 55, 42 53 S 64 49, 78 53 S 95 58, 105 56'

function hexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = []
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + Math.PI / 6
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`)
  }
  return pts.join(' ')
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

interface Active {
  incident: Incident
  status: IncidentStatus
  opacity: number
  progress: number
}

export default function CityMap({ incidents, now }: { incidents: Incident[]; now: number }) {
  const active: Active[] = []
  for (const incident of incidents) {
    const created = Date.parse(incident.created_at)
    if (Number.isNaN(created)) continue
    const status = statusAt(incident, now)
    const etaMs = incident.eta_seconds * 1000
    let opacity = 1
    if (status === 'extracted') {
      const age = now - (created + etaMs + ON_SCENE_SECONDS * 1000)
      if (age >= FADE_MS) continue
      opacity = clamp01(1 - age / FADE_MS)
    }
    const progress = etaMs > 0 ? clamp01((now - created) / etaMs) : 1
    active.push({ incident, status, opacity, progress })
  }
  // Draw oldest first so the newest incident sits on top.
  active.reverse()

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid meet"
      width="100%"
      height="100%"
      role="img"
      aria-label="Seoul dispatch map"
      style={{ display: 'block', background: '#05070a', fontFamily: FONT }}
    >
      <style>{MAP_CSS}</style>
      <defs>
        <filter id="rl-glow" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="0.7" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id="rl-river-blur" x="-10%" y="-50%" width="120%" height="200%">
          <feGaussianBlur stdDeviation="0.8" />
        </filter>
      </defs>

      {/* Background */}
      <rect x="0" y="0" width="100" height="100" fill="#05070a" />
      <g stroke={CYAN} strokeWidth="0.08" opacity="0.08">
        {GRID_LINES.map((v) => (
          <line key={`gx-${v}`} x1={v} y1="0" x2={v} y2="100" />
        ))}
        {GRID_LINES.map((v) => (
          <line key={`gy-${v}`} x1="0" y1={v} x2="100" y2={v} />
        ))}
      </g>
      <g stroke={CYAN} strokeWidth="0.15" opacity="0.14" strokeLinecap="round">
        {STREETS.map((s, i) => (
          <line key={`st-${i}`} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} />
        ))}
      </g>

      {/* Han river */}
      <g>
        <path
          d={RIVER_PATH}
          fill="none"
          stroke="#0b2a4a"
          strokeWidth="6"
          strokeLinecap="round"
          opacity="0.75"
          filter="url(#rl-river-blur)"
        />
        <path d={RIVER_PATH} fill="none" stroke="#123c66" strokeWidth="3.2" opacity="0.7" />
        <path d={RIVER_PATH} fill="none" stroke={CYAN} strokeWidth="0.1" opacity="0.25" />
        <text
          x="6"
          y="52.4"
          fontSize="1.6"
          letterSpacing="0.5"
          fill={CYAN}
          opacity="0.45"
          style={LABEL}
        >
          HAN RIVER
        </text>
      </g>

      {/* Districts */}
      {DISTRICTS.map((d) => {
        const hostile = d.danger === 2
        const color = hostile ? AMBER : CYAN
        return (
          <g key={d.id}>
            <polygon
              points={hexPoints(d.x, d.y, d.r)}
              fill={hostile ? RED : CYAN}
              fillOpacity={hostile ? 0.07 : 0.035}
              stroke={color}
              strokeWidth="0.2"
              strokeOpacity={hostile ? 0.6 : 0.4}
            />
            <text
              x={d.x}
              y={d.y - d.r + 3}
              fontSize="2.2"
              letterSpacing="0.4"
              textAnchor="middle"
              fill={color}
              opacity="0.8"
              style={LABEL}
            >
              {d.name}
            </text>
            {hostile && (
              <text
                x={d.x}
                y={d.y - d.r + 5}
                fontSize="1.3"
                letterSpacing="0.3"
                textAnchor="middle"
                fill={RED}
                opacity="0.9"
                style={LABEL}
              >
                ▲ HOSTILE
              </text>
            )}
          </g>
        )
      })}

      {/* Squad bases */}
      {SQUADS.map((s) => (
        <g key={`base-${s.id}`}>
          <polygon
            points={`${s.x},${s.y - 1.3} ${s.x + 1.3},${s.y} ${s.x},${s.y + 1.3} ${s.x - 1.3},${s.y}`}
            fill="#05070a"
            stroke={CYAN}
            strokeWidth="0.3"
          />
          <circle cx={s.x} cy={s.y} r="0.35" fill={CYAN} />
          <text
            x={s.x}
            y={s.y + 3.2}
            fontSize="1.5"
            letterSpacing="0.2"
            textAnchor="middle"
            fill={CYAN}
            opacity="0.75"
            style={LABEL}
          >
            {s.name}
          </text>
        </g>
      ))}

      {/* Flight paths (under markers) */}
      {active.map(({ incident, status, opacity }) => {
        if (status !== 'en_route') return null
        const base = squadById(incident.squad_id)
        if (!base) return null
        return (
          <line
            key={`path-${incident.id}`}
            x1={base.x}
            y1={base.y}
            x2={incident.x}
            y2={incident.y}
            stroke={RED}
            strokeWidth="0.25"
            strokeDasharray="1 0.8"
            opacity={0.7 * opacity}
          />
        )
      })}

      {/* Incident markers */}
      {active.map(({ incident, status, opacity }) => {
        const platinum = incident.tier === 'platinum'
        const arrived = status === 'on_scene'
        const color = arrived ? ARRIVED : RED
        const r = platinum ? 1.3 : 0.9
        return (
          <g key={`inc-${incident.id}`} opacity={opacity}>
            {status !== 'extracted' && (
              <circle
                className="rl-pulse"
                cx={incident.x}
                cy={incident.y}
                r={r * 1.4}
                fill="none"
                stroke={color}
                strokeWidth={platinum ? 0.35 : 0.25}
              />
            )}
            <circle
              cx={incident.x}
              cy={incident.y}
              r={r}
              fill={color}
              stroke={platinum ? '#ffffff' : 'none'}
              strokeWidth={platinum ? 0.25 : 0}
              filter="url(#rl-glow)"
            />
            <text
              x={incident.x + r + 0.8}
              y={incident.y + 0.6}
              fontSize={platinum ? 1.8 : 1.5}
              letterSpacing="0.15"
              fill={color}
              style={LABEL}
            >
              {incident.callsign}
            </text>
          </g>
        )
      })}

      {/* Squads in the air / on scene */}
      {active.map(({ incident, status, opacity, progress }) => {
        if (status === 'extracted') return null
        const base = squadById(incident.squad_id)
        if (!base) return null
        const t = status === 'on_scene' ? 1 : progress
        const x = base.x + (incident.x - base.x) * t
        const y = base.y + (incident.y - base.y) * t
        const angle = (Math.atan2(incident.y - base.y, incident.x - base.x) * 180) / Math.PI + 90
        return (
          <g
            key={`sq-${incident.id}`}
            opacity={opacity}
            style={{
              transform: `translate(${x}px, ${y}px)`,
              transition: 'transform 220ms linear',
            }}
          >
            <g transform={`rotate(${angle.toFixed(1)})`} filter="url(#rl-glow)">
              <polygon points="0,-1.2 0.9,0.8 0,0.3 -0.9,0.8" fill={CYAN} />
            </g>
          </g>
        )
      })}
    </svg>
  )
}
