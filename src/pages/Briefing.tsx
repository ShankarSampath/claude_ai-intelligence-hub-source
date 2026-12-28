import { use, useState, type ReactNode } from 'react'
import { ItemFeed, useItems } from '../components/ItemFeed'
import { Bars } from '../components/charts'
import { Badge, Card, Empty, Ext, Loading, LoadError, PageHead, Segmented, Select, Time, useNow } from '../components/ui'
import { getContent } from '../lib/content'
import { useData } from '../lib/data'
import { setParams, useRoute } from '../lib/route'
import { nextProject, rank, rotate } from '../lib/select'
import { useStore } from '../lib/store'
import { ago, dayKey, dayNumber, freshness } from '../lib/time'
import type { Item, Repo, Status, Versions, Weekly } from '../lib/types'

function Answer({ title, children, more, href }: { title: string; children: ReactNode; more: string; href: string }) {
  return (
    <Card className="flex flex-col gap-2">
      <h2 className="font-semibold">{title}</h2>
      <div className="flex-1 space-y-2 text-[13px] leading-snug">{children}</div>
      <a href={href} className="text-[13px] font-medium text-accent hover:underline">{more}</a>
    </Card>
  )
}

function Lines({ items, none }: { items: Item[]; none: string }) {
  if (!items.length) return <p className="text-muted">{none}</p>
  return (
    <ul className="space-y-2">
      {items.map((i) => (
        <li key={i.id}>
          <a href={i.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{i.headline}</a>
          <div className="text-xs text-muted">{i.org}, <Time iso={i.published} dateOnly={i.date_only} /></div>
        </li>
      ))}
    </ul>
  )
}

/** Projects with the most movement: star growth when GitHub data exists, otherwise fresh package releases. */
function RisingAgents() {
  const agents = use(getContent('agents'))
  const { data: repos } = useData<Repo[]>('repos.json')
  const { data: versions } = useData<Versions>('versions.json')
  const now = useNow()
  const growing = (repos ?? [])
    .filter((r) => r.growth && r.growth.stars > 0 && ['agents', 'agent-frameworks', 'mcp'].includes(r.topic))
    .sort((a, b) => b.growth!.stars - a.growth!.stars)
    .slice(0, 3)
  if (growing.length)
    return (
      <ul className="space-y-2">
        {growing.map((r) => (
          <li key={r.repo}>
            <Ext href={r.url}>{r.repo}</Ext>
            <div className="text-xs text-muted">{r.growth!.stars.toLocaleString('en')} new stars in {r.growth!.days} days. Attention, not proof of quality.</div>
          </li>
        ))}
      </ul>
    )
  const fresh = agents.items
    .map((a) => ({ agent: a, release: a.package ? versions?.[a.package] : undefined }))
    .filter((x) => x.release?.released)
    .sort((a, b) => b.release!.released!.localeCompare(a.release!.released!))
    .slice(0, 3)
  if (!fresh.length) return <p className="text-muted">Release data has not been collected yet.</p>
  return (
    <>
      <ul className="space-y-2">
        {fresh.map(({ agent, release }) => (
          <li key={agent.id}>
            <a href={`#/agents/${agent.id}`} className="hover:underline">{agent.name} {release!.version}</a>
            <div className="text-xs text-muted">Released {ago(release!.released!, now)}</div>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">Ordered by latest release. Star growth appears after two GitHub collections.</p>
    </>
  )
}

function Glance({ items }: { items: Item[] }) {
  const evals = use(getContent('evaltools'))
  const projects = use(getContent('projects'))
  const store = useStore()
  const now = useNow()
  const recent = items.filter((i) => freshness(i.published, i.date_only, now) !== 'background')
  const today = recent.filter((i) => freshness(i.published, i.date_only, now) === 'today' && i.kind !== 'paper')
  const day = dayNumber(dayKey(now))
  const concept = rotate(evals.concepts, (c) => `concept:${c.id}`, store.studied, day)
  const project = nextProject(projects, store.projects)
  const done = project ? (store.projects[project.id]?.length ?? 0) : 0
  const pick = (kinds: string[], pool = recent) => rank(pool.filter((i) => kinds.includes(i.kind)), now).slice(0, 3)
  const newest = [...items].sort((a, b) => b.published.localeCompare(a.published))[0]
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="glance">
      <Answer title="What happened today" more="Read the briefing" href="#/briefing?view=day">
        {today.length ? (
          <Lines items={rank(today, now).slice(0, 3)} none="" />
        ) : (
          <>
            <p>No collected source published anything in the last 24 hours.</p>
            {newest && <p className="text-muted">The newest update is from <Time iso={newest.published} dateOnly={newest.date_only} />. The list below covers the last 7 days.</p>}
          </>
        )}
      </Answer>
      <Answer title="Which new models matter" more="Compare models" href="#/models">
        <Lines items={pick(['model'])} none="No model release in the last 7 days." />
      </Answer>
      <Answer title="Which agents are gaining importance" more="Open agent intelligence" href="#/agents">
        <RisingAgents />
      </Answer>
      <Answer title="What is changing in evaluation" more="Open evaluation" href="#/evaluation">
        <Lines items={pick(['eval']).concat(rank(recent.filter((i) => i.kind === 'paper' && i.relevance.eval.score >= 7), now)).slice(0, 3)} none="No evaluation news in the last 7 days." />
      </Answer>
      <Answer title="What to learn today" more="Start the 60-minute routine" href="#/routine">
        {concept && (
          <>
            <p className="font-medium">{concept.name}</p>
            <p>{concept.question}</p>
            <p className="text-muted">Watch out: {concept.pitfall}</p>
          </>
        )}
      </Answer>
      <Answer title="What to build today" more={done ? 'Continue the project' : 'See the full plan'} href={project ? `#/build/${project.id}` : '#/build'}>
        {project ? (
          <>
            <p className="font-medium">{project.title}</p>
            <p>Next step: {project.steps.find((_, i) => !store.projects[project.id]?.includes(i))}</p>
            <p className="text-muted">{project.difficulty}, {project.hours} hours, {done} of {project.steps.length} steps done</p>
          </>
        ) : (
          <p>You have finished every project. Well done.</p>
        )}
      </Answer>
    </div>
  )
}

const SECTIONS: [string, string][] = [['models', 'Models'], ['agents', 'Agents and frameworks'], ['evaluation', 'Evaluation'], ['papers', 'Papers'], ['voice', 'Voice'], ['companies', 'Companies']]

function WeekView() {
  const { data: weeks, error, retry, loading } = useData<string[]>('weekly/index.json')
  const { params } = useRoute()
  const id = params.get('week') ?? weeks?.[0]
  const week = useData<Weekly>(id && weeks?.includes(id) ? `weekly/${id}.json` : null)
  if (loading) return <Loading what="weekly summaries" />
  if (error && !weeks) return <LoadError what="weekly summary" error={error} retry={retry} hasData={false} />
  if (!weeks?.length || !id) return <Empty title="No weekly summary yet">The first one is written on Monday.</Empty>
  const w = week.data
  return (
    <div className="space-y-4">
      <Select label="Week" value={id} onChange={(v) => setParams({ week: v })} options={weeks.map((x): [string, string] => [x, x.replace('-W', ', week ')])} />
      {week.error && <LoadError what="this week" error={week.error} retry={week.retry} hasData={Boolean(w)} />}
      {!w && week.loading && <Loading what="the week" />}
      {w && (
        <>
          <Card className="space-y-4">
            <div>
              <h2 className="font-semibold"><Time iso={w.start} /> to <Time iso={w.end} /></h2>
              <p className="text-muted">
                {w.total} updates collected{w.previous_total ? `, ${w.previous_total} the week before` : ''}. {!w.complete && 'This week is still in progress.'} Counts depend on which sources were working.
              </p>
            </div>
            <div>
              <h3 className="mb-2 text-[13px] font-medium">Most covered topics</h3>
              <Bars label="Updates per topic" bars={w.topics.slice(0, 8).map((t) => ({ label: t.label, value: t.count, detail: `${t.label}: ${t.count} this week, ${t.previous} the week before` }))} format={(n) => String(n)} />
            </div>
          </Card>
          <div className="grid gap-3 lg:grid-cols-2">
            {SECTIONS.filter(([k]) => w.highlights[k]?.length).map(([k, label]) => (
              <Card key={k}>
                <h3 className="mb-3 font-semibold">{label}</h3>
                <ul className="space-y-3">
                  {w.highlights[k]!.map((h) => (
                    <li key={h.id}>
                      <Ext href={h.url} className="font-medium">{h.headline}</Ext>
                      <p className="line-clamp-2 text-[13px] text-muted">{h.what}</p>
                      <p className="text-xs text-muted">{h.org}, <Time iso={h.published} dateOnly /></p>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

const VIEWS = [['day', 'Last 24 hours'], ['recent', 'Last 7 days'], ['all', 'Last 60 days'], ['week', 'Weekly summary'], ['archive', 'Archive']] as const
type View = (typeof VIEWS)[number][0]

function Archive({ months }: { months: string[] }) {
  const [month, setMonth] = useState(months[0])
  const { data, error, loading, retry } = useData<Item[]>(month ? `archive/${month}.json` : null)
  if (!month) return <Empty title="The archive is empty">Updates move here 60 days after they were published.</Empty>
  return (
    <div className="space-y-3">
      <Select label="Month" value={month} onChange={setMonth} options={months.map((m): [string, string] => [m, m])} />
      {error && <LoadError what="archive" error={error} retry={retry} hasData={Boolean(data)} />}
      {loading ? <Loading what="the archive" /> : <ItemFeed items={data ?? []} />}
    </div>
  )
}

export default function Briefing() {
  const { data, error, loading, retry } = useItems()
  const { data: status } = useData<Status>('status.json')
  const { params } = useRoute()
  const now = useNow()
  const items = data ?? []
  const fresh = items.filter((i) => freshness(i.published, i.date_only, now) === 'today')
  const asked = params.get('view') as View | null
  const view: View = asked && VIEWS.some(([v]) => v === asked) ? asked : 'recent'
  const pool = view === 'day' ? fresh : view === 'recent' ? items.filter((i) => freshness(i.published, i.date_only, now) !== 'background') : items
  const today = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(now)
  return (
    <>
      <PageHead title={today} intro="Your daily AI briefing for agent, evaluation and voice engineering." section="briefing" />
      {error && <div className="mb-4"><LoadError what="updates" error={error} retry={retry} hasData={items.length > 0} /></div>}
      {loading ? (
        <Loading what="today's briefing" />
      ) : (
        <div className="space-y-8">
          <Glance items={items} />
          <section className="space-y-3" aria-label="Briefing">
            <div className="flex flex-wrap items-center gap-3">
              <Segmented label="Period" value={view} onChange={(v) => setParams({ view: v })} options={VIEWS.map(([v, l]) => [v, l])} />
              <Badge>{fresh.length} in the last 24 hours</Badge>
            </div>
            {view === 'week' ? <WeekView /> : view === 'archive' ? <Archive months={status?.archive ?? []} /> : (
              <ItemFeed items={pool} hint={view === 'day' ? 'No collected source published anything in the last 24 hours. Switch to the last 7 days.' : undefined} />
            )}
          </section>
        </div>
      )}
    </>
  )
}
