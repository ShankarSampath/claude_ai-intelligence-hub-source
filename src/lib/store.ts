import { useSyncExternalStore } from 'react'

/** Everything personal lives in this browser. There is no account and nothing is sent anywhere. */
export interface SavedRef {
  title: string
  url: string
  type: string
  at: string
}

export interface RoutineDay {
  plan: Record<string, string[]>
  done: string[]
  notes: string
}

export interface State {
  theme?: 'light' | 'dark'
  utc: boolean
  saved: Record<string, SavedRef>
  read: Record<string, string>
  studied: Record<string, string>
  projects: Record<string, number[]>
  routine: Record<string, RoutineDay>
}

const KEY = 'aihub.v1'
export const emptyState = (): State => ({ utc: false, saved: {}, read: {}, studied: {}, projects: {}, routine: {} })

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Accepts anything and returns a safe state. Used for localStorage and for imported files. */
export function sanitise(raw: unknown): State {
  const out = emptyState()
  if (!isRecord(raw)) return out
  if (raw.theme === 'light' || raw.theme === 'dark') out.theme = raw.theme
  out.utc = raw.utc === true
  for (const [id, v] of Object.entries(isRecord(raw.saved) ? raw.saved : {}))
    if (isRecord(v) && typeof v.title === 'string' && typeof v.url === 'string' && /^(https?:|#\/)/.test(v.url))
      out.saved[id] = { title: v.title, url: v.url, type: String(v.type ?? 'update'), at: String(v.at ?? '') }
  for (const key of ['read', 'studied'] as const)
    for (const [id, v] of Object.entries(isRecord(raw[key]) ? raw[key] : {})) if (typeof v === 'string') out[key][id] = v
  for (const [id, v] of Object.entries(isRecord(raw.projects) ? raw.projects : {}))
    if (Array.isArray(v)) out.projects[id] = v.filter((n): n is number => Number.isInteger(n))
  for (const [day, v] of Object.entries(isRecord(raw.routine) ? raw.routine : {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !isRecord(v) || !isRecord(v.plan)) continue
    const plan: Record<string, string[]> = {}
    for (const [block, ids] of Object.entries(v.plan)) if (Array.isArray(ids)) plan[block] = ids.map(String)
    out.routine[day] = { plan, done: Array.isArray(v.done) ? v.done.map(String) : [], notes: typeof v.notes === 'string' ? v.notes : '' }
  }
  return out
}

function read(): State {
  try {
    return sanitise(JSON.parse(localStorage.getItem(KEY) ?? '{}'))
  } catch {
    return emptyState()
  }
}

let state = read()
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function update(change: (s: State) => Partial<State>): void {
  state = { ...state, ...change(state) }
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // Private browsing or a full disk: the app still works, it just will not remember.
  }
  emit()
}

export const getState = () => state
export const replaceState = (next: State) => update(() => ({ ...emptyState(), theme: undefined, ...next }))

if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      state = read()
      emit()
    }
  })

export function useStore(): State {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

function without<T>(record: Record<string, T>, id: string): Record<string, T> {
  const { [id]: _removed, ...rest } = record
  return rest
}

const stamp = () => new Date().toISOString()

export const toggleSaved = (id: string, ref: Omit<SavedRef, 'at'>) =>
  update((s) => ({ saved: s.saved[id] ? without(s.saved, id) : { ...s.saved, [id]: { ...ref, at: stamp() } } }))
export const toggleRead = (id: string) => update((s) => ({ read: s.read[id] ? without(s.read, id) : { ...s.read, [id]: stamp() } }))
export const markRead = (id: string) => update((s) => ({ read: { ...s.read, [id]: s.read[id] ?? stamp() } }))
export const toggleStudied = (id: string) =>
  update((s) => ({ studied: s.studied[id] ? without(s.studied, id) : { ...s.studied, [id]: stamp() } }))
export const toggleStep = (id: string, step: number) =>
  update((s) => {
    const done = s.projects[id] ?? []
    const next = done.includes(step) ? done.filter((n) => n !== step) : [...done, step].sort((a, b) => a - b)
    return { projects: next.length ? { ...s.projects, [id]: next } : without(s.projects, id) }
  })
export const setRoutine = (day: string, change: Partial<RoutineDay>) =>
  update((s) => ({ routine: { ...s.routine, [day]: { ...(s.routine[day] ?? { plan: {}, done: [], notes: '' }), ...change } } }))
