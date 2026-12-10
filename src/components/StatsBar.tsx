interface Props {
  active: number
  total: number
  averageEta: number
  free: number
}

function Stat({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="panel flex flex-col items-center px-1 py-2">
      <span className={`text-xl leading-none font-black tabular-nums ${tone}`}>{value}</span>
      <span className="mt-1 text-[9px] tracking-[0.2em] text-cyan-100/50">{label}</span>
    </div>
  )
}

export default function StatsBar({ active, total, averageEta, free }: Props) {
  return (
    <div className="grid grid-cols-4 gap-1.5">
      <Stat label="ACTIVE" value={String(active)} tone="text-[#ff2d4a]" />
      <Stat label="TOTAL" value={String(total)} tone="text-white" />
      <Stat label="AVG ETA" value={`${averageEta}s`} tone="text-cyan-300" />
      <Stat label="SQUADS FREE" value={`${free}/5`} tone="text-emerald-300" />
    </div>
  )
}
