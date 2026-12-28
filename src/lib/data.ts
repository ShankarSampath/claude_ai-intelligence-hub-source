import { useEffect, useSyncExternalStore } from 'react'

interface Entry {
  data?: unknown
  error?: string
  loading: boolean
  at: number
}

const cache = new Map<string, Entry>()
const listeners = new Set<() => void>()
const EMPTY: Entry = { loading: true, at: 0 }
const STALE_AFTER = 30 * 60_000

function set(path: string, entry: Entry) {
  cache.set(path, entry)
  listeners.forEach((l) => l())
}

export async function load(path: string): Promise<void> {
  const before = cache.get(path)
  if (before?.loading) return
  set(path, { data: before?.data, loading: true, at: before?.at ?? 0 })
  try {
    // "no-cache" revalidates with the server, so a new collection shows up without a hard refresh.
    const res = await fetch(`data/${path}`, { cache: 'no-cache' })
    if (!res.ok) throw new Error(res.status === 404 ? 'not-collected' : `The server answered ${res.status}`)
    // Some hosts answer a missing file with their HTML page instead of a 404.
    if (res.headers.get('content-type')?.includes('text/html')) throw new Error('not-collected')
    set(path, { data: await res.json(), loading: false, at: Date.now() })
  } catch (err) {
    // Keep whatever was loaded before: old data with a warning is better than an empty page.
    const message = err instanceof Error ? err.message : 'Unknown error'
    set(path, { data: before?.data, error: message, loading: false, at: before?.at ?? 0 })
  }
}

export function refreshStale(): void {
  for (const [path, entry] of cache) if (Date.now() - entry.at > STALE_AFTER) void load(path)
}

export function useData<T>(path: string | null) {
  const entry = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => (path && cache.get(path)) || EMPTY,
  )
  useEffect(() => {
    if (path && !cache.has(path)) void load(path)
  }, [path])
  return {
    data: entry.data as T | undefined,
    error: entry.error,
    loading: path !== null && entry.loading && entry.data === undefined,
    retry: () => path && void load(path),
  }
}

export function resetDataForTests(): void {
  cache.clear()
}
