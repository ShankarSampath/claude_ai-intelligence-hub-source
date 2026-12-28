import { useRef, useState } from 'react'
import { formatDate } from '../lib/time'
import type { Score } from '../lib/types'
import { Ext, Time } from './ui'

export interface Bar {
  label: string
  value: number
  detail?: string
}

/** One measure, one colour. The label and the value are always visible, so nothing depends on hover. */
export function Bars({ bars, format, max, label }: { bars: Bar[]; format: (n: number) => string; max?: number; label: string }) {
  const top = max ?? Math.max(...bars.map((b) => b.value), 0)
  return (
    <ul aria-label={label} className="space-y-1.5">
      {bars.map((b) => (
        <li key={b.label} title={b.detail} className="group grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 rounded text-[13px] hover:bg-raised">
          <span className="truncate" title={b.label}>{b.label}</span>
          <span className="flex items-center gap-2 border-l border-line py-0.5">
            <span className="h-4 min-w-0.5 rounded-r bg-series" style={{ width: `calc((100% - 4.5rem) * ${top ? b.value / top : 0})` }} />
            <span className="tabular-nums">{format(b.value)}</span>
          </span>
        </li>
      ))}
    </ul>
  )
}

export function ScoreChart({ scores, name }: { scores: Score[]; name: string }) {
  const first = scores[0]
  if (!first) return null
  const sorted = [...scores].sort((a, b) => (first.lower_is_better ? a.score - b.score : b.score - a.score))
  const percent = first.unit === '%'
  const unit = first.unit === 'index' ? '' : first.unit === 's' ? ' s' : first.unit
  const costs = sorted.filter((s) => s.cost_per_task !== undefined)
  return (
    <figure className="space-y-3">
      <figcaption>
        <h3 className="font-medium">
          {name} <span className="font-normal text-muted">{first.version}</span>
        </h3>
        <p className="text-xs text-muted">{first.lower_is_better ? 'Lower is better.' : 'Higher is better.'} {percent ? 'Scale runs from 0 to 100%.' : ''}</p>
      </figcaption>
      <Bars
        label={`${name} ${first.version}`}
        bars={sorted.map((s) => ({ label: s.model, value: s.score, detail: `${s.model}: ${s.score}${unit}. ${s.conditions}` }))}
        format={(n) => `${n}${unit}`}
        max={percent ? 100 : undefined}
      />
      {costs.length > 0 && <p className="text-xs text-muted">Cost per task: {costs.map((s) => `${s.model} $${s.cost_per_task}`).join(', ')}.</p>}
      <p className="text-xs leading-relaxed text-muted">
        Reported by <Ext href={first.source}>{first.reporter}</Ext>, <Time iso={first.date} />. {first.conditions} {first.note}
      </p>
    </figure>
  )
}

/** Best published score over time. A step line, because a record stands until someone beats it. */
export function RecordChart({ points, until, label }: { points: { date: string; score: number; name: string }[]; until: string; label: string }) {
  const [active, setActive] = useState<number | null>(null)
  const ref = useRef<SVGSVGElement>(null)
  if (points.length < 2) return null
  const W = 640, H = 240, L = 40, R = 12, T = 12, B = 28
  const t0 = Date.parse(points[0]!.date), t1 = Date.parse(until)
  const x = (d: string) => L + ((Date.parse(d) - t0) / (t1 - t0 || 1)) * (W - L - R)
  const y = (v: number) => T + (1 - v / 100) * (H - T - B)
  let path = `M${x(points[0]!.date)},${y(points[0]!.score)}`
  for (const p of points.slice(1)) path += `H${x(p.date)}V${y(p.score)}`
  path += `H${x(until)}`
  const years: string[] = []
  for (let yr = new Date(t0).getUTCFullYear() + 1; Date.UTC(yr, 0, 1) <= t1; yr++) years.push(`${yr}-01-01`)
  const move = (clientX: number) => {
    const box = ref.current!.getBoundingClientRect()
    const px = ((clientX - box.left) / box.width) * W
    let i = 0
    points.forEach((p, n) => { if (x(p.date) <= px) i = n })
    setActive(i)
  }
  const shown = active === null ? points.length - 1 : active
  const p = points[shown]!
  return (
    <figure className="space-y-2">
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-pan-y"
        role="img"
        aria-label={`${label}. Best score rose from ${points[0]!.score}% to ${points.at(-1)!.score}%.`}
        tabIndex={0}
        onPointerMove={(e) => move(e.clientX)}
        onPointerDown={(e) => move(e.clientX)}
        onPointerLeave={() => setActive(null)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') setActive(Math.max(0, shown - 1))
          if (e.key === 'ArrowRight') setActive(Math.min(points.length - 1, shown + 1))
        }}
      >
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--grid)" />
            <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{v}%</text>
          </g>
        ))}
        {years.map((d) => (
          <text key={d} x={x(d)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--muted)">{d.slice(0, 4)}</text>
        ))}
        <path d={path} fill="none" stroke="var(--series)" strokeWidth="2" strokeLinejoin="round" />
        {active !== null && <line x1={x(p.date)} x2={x(p.date)} y1={T} y2={H - B} stroke="var(--muted)" />}
        <circle cx={x(p.date)} cy={y(p.score)} r="4.5" fill="var(--series)" stroke="var(--surface)" strokeWidth="2" />
      </svg>
      <figcaption aria-live="polite" className="text-[13px]">
        <span className="font-medium">{p.score}%</span> {p.name}, {formatDate(p.date, { utc: true })}
        {active === null && <span className="text-muted"> (latest record; move over the chart or use the arrow keys)</span>}
      </figcaption>
    </figure>
  )
}
