import { use } from 'react'
import { Badge, Card, Code, Empty, Ext, LoadError, Loading, PageHead, SaveButton, Segmented, Select, Time, useNow } from '../components/ui'
import { getContent } from '../lib/content'
import { useData } from '../lib/data'
import { setParams, useRoute } from '../lib/route'
import { matches } from '../lib/select'
import { ago } from '../lib/time'
import type { Repo } from '../lib/types'

const TOPIC: Record<string, string> = { 'agent-frameworks': 'Agent frameworks', agents: 'Agents', mcp: 'MCP and A2A', evaluation: 'Evaluation', observability: 'Observability', rag: 'RAG', voice: 'Voice', serving: 'Serving' }

export default function Radar() {
  const watch = use(getContent('repos'))
  const { data, error, loading, retry } = useData<Repo[]>('repos.json')
  const { params } = useRoute()
  const now = useNow()
  const get = (k: string) => params.get(k) ?? ''
  const list = get('list') || 'watch'
  const live = new Map((data ?? []).map((r) => [r.key, r]))
  const rows = [
    ...(list === 'watch' ? watch.map((w) => ({ w, r: live.get(w.repo), name: w.repo, topic: w.topic })) : []),
    ...(list === 'new' ? (data ?? []).filter((r) => !r.watch).map((r) => ({ w: undefined, r, name: r.repo, topic: r.topic })) : []),
  ]
    .filter((x) => (!get('t') || x.topic === get('t')) && (!get('rq') || matches(`${x.name} ${x.w?.why ?? ''} ${x.r?.description ?? ''}`, get('rq'))))
    .sort((a, b) => {
      if (get('s') === 'stars') return (b.r?.stars ?? 0) - (a.r?.stars ?? 0)
      if (get('s') === 'updated') return (b.r?.updated ?? '').localeCompare(a.r?.updated ?? '')
      return (b.r?.growth?.stars ?? 0) - (a.r?.growth?.stars ?? 0)
    })
  const topics = [...new Set([...watch.map((w) => w.topic), ...(data ?? []).map((r) => r.topic)])]
  return (
    <>
      <PageHead title="GitHub radar" intro="Repositories worth your time. Stars measure attention, not quality, so each reviewed entry says why it is useful and what to try first." section="radar" />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Segmented label="List" value={list} onChange={(v) => setParams({ list: v })} options={[['watch', 'Reviewed'], ['new', 'New and trending']]} />
        <label className="flex flex-1 basis-40 flex-col gap-1 text-xs text-muted">
          Find a repository
          <input type="search" value={get('rq')} onChange={(e) => setParams({ rq: e.target.value })} className="h-8 rounded-md border border-line bg-surface px-2 text-[13px] text-ink" />
        </label>
        <Select label="Topic" value={get('t')} onChange={(v) => setParams({ t: v })} options={[['', 'All topics'], ...topics.map((t): [string, string] => [t, TOPIC[t] ?? t])]} />
        <Select label="Sort" value={get('s')} onChange={(v) => setParams({ s: v })} options={[['', 'Recent star growth'], ['stars', 'Total stars'], ['updated', 'Last updated']]} />
      </div>
      {error && <div className="mb-4"><LoadError what="GitHub data" error={error} retry={retry} hasData={Boolean(data)} /></div>}
      {loading && <Loading what="GitHub data" />}
      {!loading && rows.length === 0 && (
        <Empty title={list === 'new' && !data ? 'Waiting for the first GitHub collection' : 'No repository matches'}>
          {list === 'new' && !data && 'New repositories appear here after the scheduled job has run on GitHub.'}
        </Empty>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        {rows.map(({ w, r, name, topic }) => (
          <Card key={name} className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <h2 className="min-w-0 font-semibold break-words"><Ext href={r?.url ?? `https://github.com/${name}`} className="text-ink">{r?.repo ?? name}</Ext></h2>
              <SaveButton id={`repo:${name}`} item={{ title: name, url: r?.url ?? `https://github.com/${name}`, type: 'Repository' }} />
            </div>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
              <Badge>{TOPIC[topic] ?? topic}</Badge>
              <span>{w?.org ?? r?.owner}</span>
              {r ? (
                <>
                  <span className="tabular-nums">{r.stars.toLocaleString('en')} stars{r.growth ? ` (${r.growth.stars >= 0 ? '+' : ''}${r.growth.stars.toLocaleString('en')} in ${r.growth.days} ${r.growth.days === 1 ? 'day' : 'days'})` : ''}</span>
                  <span title={r.updated}>Updated {ago(r.updated, now)}</span>
                  <span>{r.language ?? 'Language not stated'}</span>
                  <span>{r.license ?? 'No licence found'}</span>
                  {r.archived && <Badge tone="warn">Archived</Badge>}
                </>
              ) : (
                <span>Stars, language and licence appear after the first GitHub collection.</span>
              )}
            </p>
            {r?.description && <p className="leading-relaxed">{r.description}</p>}
            {w ? (
              <>
                <p><span className="text-muted">Why it is useful:</span> {w.why}</p>
                <p><span className="text-muted">Try first:</span> {w.first}</p>
                <div className="mt-auto"><Code code={w.install} label="install command" /></div>
              </>
            ) : (
              <p className="text-[13px] text-muted">Found by search, not reviewed. Created <Time iso={r!.created} dateOnly />. Install steps are in its README. Read the code and check the licence before you run it.</p>
            )}
          </Card>
        ))}
      </div>
    </>
  )
}
