import { Pause, Play, RotateCcw } from 'lucide-react'
import { use, useEffect, useState } from 'react'
import { useItems } from '../components/ItemFeed'
import { Button, Card, cx, Ext, Loading, LoadError, PageHead, Time, useNow } from '../components/ui'
import { getContent } from '../lib/content'
import { BLOCKS, buildPlan, type Library } from '../lib/select'
import { getState, markRead, setRoutine, toggleStudied, useStore } from '../lib/store'
import { dayKey, streak } from '../lib/time'

function Timer({ minutes }: { minutes: number }) {
  const [left, setLeft] = useState(minutes * 60)
  const [end, setEnd] = useState<number | null>(null)
  useEffect(() => {
    if (end === null) return
    // Works from the end time, so a sleeping tab does not slow the clock.
    const timer = setInterval(() => {
      const rest = Math.max(0, Math.round((end - Date.now()) / 1000))
      setLeft(rest)
      if (rest === 0) setEnd(null)
    }, 500)
    return () => clearInterval(timer)
  }, [end])
  const text = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  return (
    <div className="flex items-center gap-1.5">
      <span className="min-w-11 text-right tabular-nums" role="timer">{left === 0 ? 'Time is up' : text}</span>
      {left > 0 && (
        <Button label={end ? 'Pause timer' : `Start ${minutes} minute timer`} onClick={() => setEnd(end ? null : Date.now() + left * 1000)}>
          {end ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
        </Button>
      )}
      {left < minutes * 60 && <Button label="Reset timer" onClick={() => { setEnd(null); setLeft(minutes * 60) }}><RotateCcw className="size-3.5" /></Button>}
    </div>
  )
}

interface Entry { title: string; detail: string; href: string; date?: { iso: string; only?: boolean } }

function resolve(ref: string, lib: Library, projects: Record<string, number[]>): Entry | null {
  const split = ref.indexOf(':')
  const type = ref.slice(0, split), id = ref.slice(split + 1)
  const find = <T extends { id: string }>(list: T[]) => list.find((x) => x.id === id)
  if (type === 'item') {
    const i = find(lib.items)
    return i ? { title: i.headline, detail: i.implications ?? i.what, href: i.url, date: { iso: i.published, only: i.date_only } } : null
  }
  if (type === 'agent') {
    const a = find(lib.agents)
    return a ? { title: `Agent profile: ${a.name}`, detail: a.what, href: `#/agents/${a.id}` } : null
  }
  if (type === 'concept') {
    const c = find(lib.concepts)
    return c ? { title: `Concept: ${c.name}`, detail: `${c.question} ${c.measure}`, href: '#/evaluation?tab=concepts' } : null
  }
  if (type === 'tool') {
    const t = find(lib.tools)
    return t ? { title: `Tool: ${t.name}`, detail: t.evaluates, href: `#/evaluation/${t.id}` } : null
  }
  if (type === 'repo') {
    const r = lib.repos.find((x) => x.repo === id)
    return r ? { title: `Repository: ${r.repo}`, detail: r.first, href: `https://github.com/${r.repo}` } : null
  }
  const p = find(lib.projects)
  return p ? { title: p.title, detail: `Next step: ${p.steps.find((_, i) => !projects[p.id]?.includes(i)) ?? 'all steps are done'}`, href: `#/build/${p.id}` } : null
}

export default function Routine() {
  const agents = use(getContent('agents')).items
  const evals = use(getContent('evaltools'))
  const repos = use(getContent('repos'))
  const projects = use(getContent('projects'))
  const { data: items, error, loading, retry } = useItems()
  const store = useStore()
  const now = useNow()
  const today = dayKey(now)
  const lib: Library = { items: items ?? [], agents, concepts: evals.concepts, tools: evals.items, repos, projects }
  const saved = store.routine[today]
  const make = () => setRoutine(today, { plan: buildPlan(lib, getState(), today, new Date()), done: [] })
  // Picks are fixed for the day, so the list does not change while you tick things off.
  useEffect(() => {
    if (items && !getState().routine[today]?.plan.news) make()
  })
  if (loading) return <Loading what="today's plan" />
  const done = saved?.done ?? []
  const refs = BLOCKS.flatMap((b) => saved?.plan[b.id] ?? [])
  const toggle = (ref: string) => {
    const was = done.includes(ref)
    setRoutine(today, { done: was ? done.filter((d) => d !== ref) : [...done, ref] })
    if (was) return
    if (ref.startsWith('item:')) markRead(ref.slice(5))
    else if (!ref.startsWith('project:') && !store.studied[ref]) toggleStudied(ref)
  }
  const week = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(now)
    d.setDate(d.getDate() - (13 - i))
    return dayKey(d)
  })
  const days = streak(store.routine, today)
  return (
    <>
      <PageHead title="My 60-minute AI engineering routine" intro="Picked for today from fresh updates and from topics you have not studied yet. Your progress stays in this browser." section="briefing" />
      {error && <div className="mb-4"><LoadError what="updates" error={error} retry={retry} hasData={Boolean(items)} /></div>}
      <Card className="mb-4 flex flex-wrap items-center gap-x-8 gap-y-3">
        <p data-testid="routine-progress"><span className="text-lg font-semibold tabular-nums">{refs.filter((r) => done.includes(r)).length} of {refs.length}</span> <span className="text-muted">done today</span></p>
        <p><span className="text-lg font-semibold tabular-nums">{days}</span> <span className="text-muted">{days === 1 ? 'day' : 'days'} in a row</span></p>
        <ul className="flex gap-1" aria-label="Last 14 days">
          {week.map((d) => {
            const n = store.routine[d]?.done.length ?? 0
            return <li key={d} title={`${d}: ${n} done`} aria-label={`${d}: ${n} done`} className={cx('size-4 rounded-sm border', n ? 'border-series bg-series' : 'border-line bg-raised')} />
          })}
        </ul>
        <div className="ml-auto"><Button onClick={make} disabled={done.length > 0} label={done.length ? 'New picks are available until you tick the first item' : 'Choose again using what you have read'}>New picks</Button></div>
      </Card>
      <ol className="space-y-3">
        {BLOCKS.map((b, n) => (
          <li key={b.id}>
            <Card>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">{n + 1}. {b.title} <span className="font-normal text-muted">{b.minutes} minutes</span></h2>
                <Timer minutes={b.minutes} />
              </div>
              <ul className="space-y-3">
                {(saved?.plan[b.id] ?? []).map((ref) => {
                  const e = resolve(ref, lib, store.projects)
                  if (!e) return null
                  return (
                    <li key={ref} className="flex items-start gap-2.5">
                      <input type="checkbox" aria-label={`Done: ${e.title}`} checked={done.includes(ref)} onChange={() => toggle(ref)} className="mt-0.5 size-4 shrink-0 cursor-pointer accent-(--accent)" />
                      <div className="min-w-0">
                        {e.href.startsWith('#') ? <a href={e.href} className="font-medium text-accent hover:underline">{e.title}</a> : <Ext href={e.href} className="font-medium">{e.title}</Ext>}
                        {e.date && <span className="ml-2 text-xs text-muted"><Time iso={e.date.iso} dateOnly={e.date.only} /></span>}
                        <p className="line-clamp-2 max-w-[80ch] text-muted">{e.detail}</p>
                      </div>
                    </li>
                  )
                })}
              </ul>
              {saved && !saved.plan[b.id]?.length && <p className="text-muted">Nothing unread for this block. Continue your project instead.</p>}
            </Card>
          </li>
        ))}
      </ol>
      <label className="mt-4 block space-y-1">
        <span className="font-medium">What I learned today</span>
        <textarea rows={4} value={saved?.notes ?? ''} onChange={(e) => setRoutine(today, { notes: e.target.value })} className="block w-full rounded-lg border border-line bg-surface p-3" />
      </label>
    </>
  )
}
