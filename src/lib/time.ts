const HOUR = 3_600_000
const DAY = 24 * HOUR

export type Freshness = 'today' | 'week' | 'background'

/** Date-only sources carry no time, so they count as recent until the end of the following UTC day. */
export function ageMs(published: string, dateOnly: boolean | undefined, now: Date): number {
  const t = Date.parse(published)
  return Math.max(0, now.getTime() - (dateOnly ? t + DAY : t))
}

export function freshness(published: string, dateOnly: boolean | undefined, now: Date): Freshness {
  const age = ageMs(published, dateOnly, now)
  return age <= DAY ? 'today' : age <= 7 * DAY ? 'week' : 'background'
}

export const FRESH_LABEL: Record<Freshness, string> = { today: 'Last 24 hours', week: 'Last 7 days', background: 'Background' }

export function formatDate(iso: string, opts: { utc: boolean; dateOnly?: boolean; time?: boolean }): string {
  const date = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso)
  const dayOnly = opts.dateOnly || iso.length === 10
  // A date without a time must not move to another day because of the reader's timezone.
  const zone = opts.utc || dayOnly ? 'UTC' : undefined
  const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: zone }).format(date)
  if (!opts.time || dayOnly) return day
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: zone, timeZoneName: 'short' }).format(date)
  return `${day}, ${time}`
}

export function ago(iso: string, now: Date): string {
  const ms = now.getTime() - Date.parse(iso)
  if (ms < 60_000) return 'just now'
  if (ms < HOUR) return `${Math.floor(ms / 60_000)} min ago`
  if (ms < 2 * DAY) return `${Math.floor(ms / HOUR)} h ago`
  return `${Math.floor(ms / DAY)} days ago`
}

/** Local calendar day, used as the key for the daily routine. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function dayNumber(key: string): number {
  return Math.floor(Date.parse(`${key}T00:00:00Z`) / DAY)
}

export function streak(days: Record<string, { done: string[] }>, today: string): number {
  let n = dayNumber(today)
  const active = new Set(Object.entries(days).filter(([, d]) => d.done.length > 0).map(([k]) => dayNumber(k)))
  if (!active.has(n)) n -= 1 // today is still open, so it does not break the streak
  let count = 0
  while (active.has(n - count)) count += 1
  return count
}
