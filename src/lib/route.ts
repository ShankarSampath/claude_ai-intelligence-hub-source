import { useSyncExternalStore } from 'react'

export interface Route {
  page: string
  sub: string
  params: URLSearchParams
}

export function parseHash(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?')
  const [page = '', ...rest] = path.split('/')
  let sub = rest.join('/')
  try {
    sub = decodeURIComponent(sub)
  } catch {
    // A malformed link still opens the page itself.
  }
  return { page: page || 'briefing', sub, params: new URLSearchParams(query) }
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(
    (cb) => {
      window.addEventListener('hashchange', cb)
      return () => window.removeEventListener('hashchange', cb)
    },
    () => window.location.hash,
  )
  return parseHash(hash)
}

/** Filters live in the address, so a filtered view can be bookmarked and the back button works. */
export function setParams(change: Record<string, string | undefined>): void {
  const { page, sub, params } = parseHash(window.location.hash)
  for (const [k, v] of Object.entries(change)) v ? params.set(k, v) : params.delete(k)
  const query = params.toString()
  const next = `#/${page}${sub ? `/${encodeURIComponent(sub)}` : ''}${query ? `?${query}` : ''}`
  history.replaceState(null, '', next)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}
