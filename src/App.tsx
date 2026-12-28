import {
  Activity, AudioLines, BarChart3, Bookmark, Bot, Boxes, Building2, FileText, FolderGit2, Hammer, Menu, Moon, Newspaper, Search as SearchIcon, Sun, Timer, ClipboardCheck, X,
} from 'lucide-react'
import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, cx, Empty, Loading, Notice } from './components/ui'
import { refreshStale } from './lib/data'
import { setParams, useRoute } from './lib/route'
import { update, useStore } from './lib/store'

const PAGES = [
  { id: 'briefing', label: 'Briefing', icon: Newspaper, page: lazy(() => import('./pages/Briefing')) },
  { id: 'routine', label: '60-minute routine', icon: Timer, page: lazy(() => import('./pages/Routine')) },
  { id: 'agents', label: 'Agents', icon: Bot, page: lazy(() => import('./pages/Agents')) },
  { id: 'evaluation', label: 'Evaluation', icon: ClipboardCheck, page: lazy(() => import('./pages/Evaluation')) },
  { id: 'voice', label: 'Voice AI', icon: AudioLines, page: lazy(() => import('./pages/Voice')) },
  { id: 'models', label: 'Models', icon: Boxes, page: lazy(() => import('./pages/Models')) },
  { id: 'benchmarks', label: 'Benchmarks', icon: BarChart3, page: lazy(() => import('./pages/Benchmarks')) },
  { id: 'papers', label: 'Papers', icon: FileText, page: lazy(() => import('./pages/Papers')) },
  { id: 'radar', label: 'GitHub radar', icon: FolderGit2, page: lazy(() => import('./pages/Radar')) },
  { id: 'companies', label: 'Companies', icon: Building2, page: lazy(() => import('./pages/Companies')) },
  { id: 'build', label: 'What to build', icon: Hammer, page: lazy(() => import('./pages/Build')) },
  { id: 'saved', label: 'Saved', icon: Bookmark, page: lazy(() => import('./pages/Saved')) },
  { id: 'status', label: 'Sources and status', icon: Activity, page: lazy(() => import('./pages/StatusPage')) },
]
const SearchPage = lazy(() => import('./pages/Search'))

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <Notice tone="bad" action={<Button onClick={() => location.reload()}>Reload</Button>}>
        This page could not be shown. A new version may have been published while it was open.
      </Notice>
    )
  }
}

function Nav({ current, onNavigate }: { current: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Sections" className="space-y-0.5">
      {PAGES.map(({ id, label, icon: Icon }) => (
        <a key={id} href={`#/${id}`} onClick={onNavigate} aria-current={current === id ? 'page' : undefined}
          className={cx('flex min-h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] font-medium', current === id ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-raised hover:text-ink')}>
          <Icon className="size-4" /> {label}
        </a>
      ))}
    </nav>
  )
}

export default function App() {
  const { page, sub, params } = useRoute()
  const store = useStore()
  const [menu, setMenu] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const main = useRef<HTMLElement>(null)
  const [systemDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false)
  const dark = (store.theme ?? (systemDark ? 'dark' : 'light')) === 'dark'
  const current = PAGES.find((p) => p.id === page)
  const title = page === 'search' ? 'Search' : (current?.label ?? 'Not found')

  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light' }, [dark])
  useEffect(() => {
    document.title = `${title} · AI Intelligence Hub`
    window.scrollTo(0, 0)
  }, [title, page, sub])
  useEffect(() => {
    const visible = () => document.visibilityState === 'visible' && refreshStale()
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)
      if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        input.current?.focus()
      }
      if (e.key === 'Escape') setMenu(false)
    }
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('keydown', key)
    }
  }, [])

  const search = (q: string) => {
    if (page === 'search') setParams({ q })
    else window.location.hash = `#/search?q=${encodeURIComponent(q)}`
  }
  const Page = page === 'search' ? SearchPage : current?.page
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[14rem_minmax(0,1fr)]">
      <a href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus() }} className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-surface focus:p-3">Skip to content</a>
      <aside className="sticky top-0 hidden h-dvh overflow-y-auto border-r border-line bg-surface p-3 lg:block">
        <a href="#/briefing" className="mb-4 flex items-center gap-2 px-2 pt-1 font-semibold"><img src="favicon.svg" alt="" className="size-6" /> AI Intelligence Hub</a>
        <Nav current={page} />
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-20 border-b border-line bg-surface">
          <div className="mx-auto flex h-13 max-w-6xl items-center gap-2 px-4 lg:px-6">
            <div className="lg:hidden"><Button label={menu ? 'Close menu' : 'Open menu'} onClick={() => setMenu(!menu)}>{menu ? <X className="size-4" /> : <Menu className="size-4" />}</Button></div>
            <form role="search" className="relative min-w-0 flex-1" onSubmit={(e) => { e.preventDefault(); search(input.current?.value ?? '') }}>
              <SearchIcon className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted" />
              <input ref={input} type="search" aria-label="Search everything" placeholder="Search everything" key={page === 'search' ? 'search' : 'other'} autoFocus={page === 'search'} defaultValue={page === 'search' ? (params.get('q') ?? '') : ''}
                onChange={(e) => { if (page === 'search' || e.target.value.length > 1) search(e.target.value) }} className="h-8 w-full max-w-md rounded-md border border-line bg-page pr-2 pl-8 text-[13px]" />
            </form>
            <Button label={store.utc ? 'Showing UTC. Switch to local time' : 'Showing local time. Switch to UTC'} onClick={() => update((s) => ({ utc: !s.utc }))}>{store.utc ? 'UTC' : 'Local'}</Button>
            <Button label={dark ? 'Use light mode' : 'Use dark mode'} onClick={() => update(() => ({ theme: dark ? 'light' : 'dark' }))}>{dark ? <Sun className="size-4" /> : <Moon className="size-4" />}</Button>
          </div>
          {menu && <div className="max-h-[calc(100dvh-3.25rem)] overflow-y-auto border-t border-line bg-surface p-3 lg:hidden"><Nav current={page} onNavigate={() => setMenu(false)} /></div>}
        </header>
        <main id="main" ref={main} tabIndex={-1} className="mx-auto max-w-6xl px-4 py-6 outline-none lg:px-6">
          <Boundary key={page}>
            <Suspense fallback={<Loading what={title.toLowerCase()} />}>
              {Page ? <Page /> : <Empty title="This page does not exist"><a href="#/briefing" className="text-accent hover:underline">Go to the briefing</a></Empty>}
            </Suspense>
          </Boundary>
        </main>
      </div>
    </div>
  )
}
