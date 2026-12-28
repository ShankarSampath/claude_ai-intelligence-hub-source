export type Role = 'agent' | 'eval' | 'voice'
export type Kind = 'model' | 'agent' | 'eval' | 'paper' | 'release' | 'company' | 'voice'

export interface Item {
  id: string
  headline: string
  org: string
  published: string
  date_only?: boolean
  url: string
  source: string
  source_id: string
  tier: 'official' | 'registry' | 'press' | 'community'
  confidence: 'confirmed' | 'detected' | 'reported' | 'discussion'
  kind: Kind
  topics: string[]
  relevance: Record<Role, { score: number; why: string }>
  class: string
  class_reason: string
  what: string
  why?: string
  technical?: string
  changed?: string
  implications?: string
  limitations?: string
  analysis_by: string
  first_seen: string
  also: { name: string; url: string }[]
  authors?: string[]
  abstract?: string
  code?: string | null
  basis?: string
}

export interface Model {
  id: string
  name: string
  org: string
  context: number | null
  max_output: number | null
  price_in: number | null
  price_out: number | null
  price_cached: number | null
  caps: string[]
  tracked: boolean
  in_registry: boolean
  mode?: string
  released?: string
  release_source?: string
  license?: string
  type?: string
  notes?: string
  weights?: string
  retires?: string | null
  first_seen?: string
}

export interface Score {
  group: string
  benchmark: string
  version: string
  reporter: string
  source: string
  date: string
  dimension: string[]
  conditions: string
  model: string
  score: number
  unit: string
  lower_is_better?: boolean
  note?: string
  cost_per_task?: number
}

export interface Benchmark {
  id: string
  name: string
  measures: string
  method: string
  limits: string
  url: string
  status?: string
}

export type MatrixValue = 'yes' | 'part' | 'no'

export interface Agent {
  id: string
  name: string
  category: string
  developer: string
  status: string
  what: string
  problem: string
  architecture: string
  workflow: string[]
  different: string
  models: string
  integrations: string
  strengths: string[]
  weaknesses: string[]
  use_cases: string[]
  repo: string
  docs: string
  project: { title: string; steps: string[] }
  matrix: Record<string, MatrixValue>
  package?: string
  install?: string
  checked: string
}

export interface EvalTool {
  id: string
  name: string
  maker: string
  status: string
  evaluates: string
  how: string
  metrics: string[]
  architecture: string
  integration: { language: string; code: string }
  strengths: string[]
  limitations: string[]
  alternatives: string[]
  exercise: string
  docs: string
  repo?: string
  matrix: Record<string, MatrixValue>
  package?: string | null
  install?: string
  checked: string
}

export interface Matrix {
  checked: string
  matrix_columns: [string, string][]
  matrix_note: string
}

export interface AgentContent extends Matrix {
  items: Agent[]
  concepts: { id: string; name: string; summary: string; practice: string }[]
}

export interface EvalConcept {
  id: string
  name: string
  question: string
  measure: string
  pitfall: string
}

export interface EvalContent extends Matrix {
  items: EvalTool[]
  concepts: EvalConcept[]
}

export interface Project {
  id: string
  title: string
  objective: string
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced'
  hours: string
  tech: string[]
  architecture: string[]
  steps: string[]
  references: { name: string; url: string }[]
  output: string
  criteria: string[]
  tags: string[]
}

export interface WatchRepo {
  repo: string
  topic: string
  org: string
  why: string
  install: string
  first: string
}

export interface Repo {
  key: string
  repo: string
  url: string
  description: string
  owner: string
  stars: number
  language: string | null
  license: string | null
  updated: string
  created: string
  archived: boolean
  topic: string
  watch: boolean
  growth: { stars: number; days: number } | null
}

export interface VoiceContent {
  checked: string
  providers: { category: string; name: string; maker: string; open: boolean; detail: string; source: string; source_name: string }[]
  concepts: { name: string; summary: string; measure: string }[]
  protocol: { title: string; detail: string }[]
  example: { title: string; language: string; code: string }
}

export interface Company {
  id: string
  name: string
  match: string
  focus: string
  links: { name: string; url: string }[]
  feed: boolean
}

export interface SourceStatus {
  id: string
  name: string
  tier: string
  url: string
  schedule: string
  sections: string[]
  ok: boolean | null
  last_attempt: string | null
  last_success: string | null
  count: number
  error: string | null
  note: string | null
  failures: number
}

export interface Status {
  generated_at: string
  sections: Record<string, string | null>
  sources: Record<string, SourceStatus>
  archive?: string[]
  topics?: Record<string, string>
}

export interface SweRow {
  name: string
  date: string
  score: number
  cost: number | null
  org: string
  harness: string | null
  attempts: string | null
  url: string | null
}

export type SweBench = Record<
  string,
  { latest: string; submissions: number; history: { date: string; score: number; name: string }[]; top: SweRow[]; same_harness: SweRow[] }
>

export type Versions = Record<string, { version: string; released: string | null; url: string }>

export interface WeeklyHighlight {
  id: string
  headline: string
  url: string
  org: string
  published: string
  class: string
  what: string
}

export interface Weekly {
  id: string
  start: string
  end: string
  complete: boolean
  generated_at: string
  total: number
  previous_total: number
  counts: Record<string, number>
  topics: { id: string; label: string; count: number; previous: number }[]
  highlights: Record<string, WeeklyHighlight[]>
}
