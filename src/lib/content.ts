/** Curated reference notes from /content, checked by `aihub validate` in CI. Each page imports only what it needs. */
import type { AgentContent, Benchmark, Company, EvalContent, Project, Score, VoiceContent, WatchRepo } from './types'

const pick = <T>(load: () => Promise<{ default: unknown }>) => () => load().then((m) => m.default as T)

export const content = {
  agents: pick<AgentContent>(() => import('../../content/agents.json')),
  evaltools: pick<EvalContent>(() => import('../../content/evaltools.json')),
  benchmarks: pick<{ checked: string; benchmarks: Benchmark[]; scores: Score[] }>(() => import('../../content/benchmarks.json')),
  projects: pick<Project[]>(() => import('../../content/projects.json')),
  repos: pick<WatchRepo[]>(() => import('../../content/repos.json')),
  voice: pick<VoiceContent>(() => import('../../content/voice.json')),
  companies: pick<Company[]>(() => import('../../content/companies.json')),
}

type Name = keyof typeof content
type Value<N extends Name> = Awaited<ReturnType<(typeof content)[N]>>
const cache = new Map<Name, Promise<unknown>>()

export function getContent<N extends Name>(name: N): Promise<Value<N>> {
  if (!cache.has(name)) cache.set(name, content[name]())
  return cache.get(name) as Promise<Value<N>>
}
