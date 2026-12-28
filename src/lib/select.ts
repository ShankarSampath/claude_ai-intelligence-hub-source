import type { Agent, EvalConcept, EvalTool, Item, Kind, Model, Project, WatchRepo } from './types'
import { dayNumber, freshness, type Freshness } from './time'

export const topScore = (i: Item) => Math.max(i.relevance.agent.score, i.relevance.eval.score, i.relevance.voice.score)
/** Agent and evaluation work come first, voice is the third focus. */
export const focusScore = (i: Item) =>
  Math.max(i.relevance.agent.score, i.relevance.eval.score) * 10 + Math.min(i.relevance.agent.score, i.relevance.eval.score) + i.relevance.voice.score / 2

const FRESH_RANK: Record<Freshness, number> = { today: 2, week: 1, background: 0 }

/** Fresh first, then written analysis, then relevance. Papers yield to news in mixed lists; they have their own page. */
export function rank(items: Item[], now: Date): Item[] {
  const key = (i: Item) =>
    FRESH_RANK[freshness(i.published, i.date_only, now)] * 1000 + (i.analysis_by === 'rules' ? 0 : 40) - (i.kind === 'paper' ? 30 : 0) + focusScore(i)
  return [...items].sort((a, b) => key(b) - key(a) || b.published.localeCompare(a.published) || a.id.localeCompare(b.id))
}

export interface Filters {
  q?: string
  org?: string
  topic?: string
  cls?: string
  min?: number
  from?: string
  to?: string
  unread?: boolean
  kinds?: Kind[]
}

export function matches(text: string, q: string): boolean {
  const hay = text.toLowerCase()
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w))
}

export const itemText = (i: Item) =>
  [i.headline, i.org, i.source, i.what, i.why, i.technical, i.abstract, i.topics.join(' '), i.authors?.join(' ')].filter(Boolean).join(' ')

export function filterItems(items: Item[], f: Filters, read: Record<string, string>): Item[] {
  return items.filter(
    (i) =>
      (!f.q || matches(itemText(i), f.q)) &&
      (!f.org || i.org === f.org) &&
      (!f.topic || i.topics.includes(f.topic)) &&
      (!f.cls || i.class === f.cls) &&
      (!f.min || topScore(i) >= f.min) &&
      (!f.from || i.published.slice(0, 10) >= f.from) &&
      (!f.to || i.published.slice(0, 10) <= f.to) &&
      (!f.unread || !read[i.id]) &&
      (!f.kinds || f.kinds.includes(i.kind)),
  )
}

export type CompanyArea = 'Models' | 'Agent products' | 'API and pricing' | 'Research' | 'Voice' | 'Deals' | 'Other'

export function companyArea(i: Item): CompanyArea {
  if (/\b(acquir\w+|acquisition|partner(?:s|ship|ing)?|merger)\b/i.test(i.headline)) return 'Deals'
  if (i.kind === 'model') return 'Models'
  if (i.kind === 'paper' || i.kind === 'eval') return 'Research'
  if (i.topics.includes('api-change')) return 'API and pricing'
  if (i.kind === 'voice') return 'Voice'
  if (i.kind === 'agent' || i.kind === 'release') return 'Agent products'
  return 'Other'
}

/** Vendors name one model differently in prose and in IDs, so names are compared in a reduced form. */
const reduce = (s: string) => s.toLowerCase().replace(/^(claude|deepseek)\s+/, '').replace(/[^a-z0-9.]/g, '')
export const hasScore = (m: Model, scored: Iterable<string>) => [...scored].some((s) => reduce(s).startsWith(reduce(m.name)))

// ---- 60 minute routine -------------------------------------------------------------------------

export const BLOCKS = [
  { id: 'news', title: 'Important news', minutes: 10 },
  { id: 'models', title: 'Models and agents', minutes: 15 },
  { id: 'eval', title: 'Evaluation research and tools', minutes: 15 },
  { id: 'papers', title: 'A paper and a repository', minutes: 10 },
  { id: 'build', title: 'Hands-on experiment', minutes: 10 },
] as const
export type BlockId = (typeof BLOCKS)[number]['id']

export interface Library {
  items: Item[]
  agents: Agent[]
  concepts: EvalConcept[]
  tools: EvalTool[]
  repos: WatchRepo[]
  projects: Project[]
}

/** Next thing not studied yet, starting from a place that moves with the calendar. */
export function rotate<T>(list: T[], id: (t: T) => string, studied: Record<string, string>, day: number): T | undefined {
  if (!list.length) return undefined
  const start = day % list.length
  const ordered = [...list.slice(start), ...list.slice(0, start)]
  return ordered.find((t) => !studied[id(t)]) ?? ordered[0]
}

/** Continue a started project; otherwise suggest the easiest one that is not finished. */
export function nextProject(projects: Project[], progress: Record<string, number[]>): Project | undefined {
  const open = projects.filter((p) => (progress[p.id]?.length ?? 0) < p.steps.length)
  const level = { Beginner: 0, Intermediate: 1, Advanced: 2 }
  return open.find((p) => progress[p.id]?.length) ?? [...open].sort((a, b) => level[a.difficulty] - level[b.difficulty])[0]
}

export function buildPlan(
  lib: Library,
  user: { read: Record<string, string>; studied: Record<string, string>; projects: Record<string, number[]> },
  day: string,
  now: Date,
): Record<BlockId, string[]> {
  const n = dayNumber(day)
  const used = new Set<string>()
  const take = (pool: Item[], count: number) => {
    const picks = rank(pool.filter((i) => !user.read[i.id] && !used.has(i.id)), now).slice(0, count)
    picks.forEach((i) => used.add(i.id))
    return picks.map((i) => `item:${i.id}`)
  }
  const ref = (type: string, value: { id: string } | undefined) => (value ? [`${type}:${value.id}`] : [])
  const news = take(lib.items.filter((i) => i.kind !== 'paper'), 3) // first choice goes to the news block
  const evalItems = take(lib.items.filter((i) => i.kind === 'eval'), 1)
  const modelItems = take(lib.items.filter((i) => i.kind === 'model'), 1)
  const paper = take(lib.items.filter((i) => i.kind === 'paper'), 1)
  const repo = rotate(lib.repos, (r) => `repo:${r.repo}`, user.studied, n)
  return {
    news,
    models: [...modelItems, ...ref('agent', rotate(lib.agents.filter((a) => a.status === 'Active'), (a) => `agent:${a.id}`, user.studied, n))],
    eval: [
      ...evalItems,
      ...ref('concept', rotate(lib.concepts, (c) => `concept:${c.id}`, user.studied, n)),
      ...ref('tool', rotate(lib.tools.filter((t) => t.status.startsWith('Active')), (t) => `tool:${t.id}`, user.studied, n)),
    ],
    papers: [...paper, ...(repo ? [`repo:${repo.repo}`] : [])],
    build: ref('project', nextProject(lib.projects, user.projects)),
  }
}
