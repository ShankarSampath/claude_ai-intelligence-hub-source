import { use } from 'react'
import { useItems } from '../components/ItemFeed'
import { Badge, Card, Empty, Ext, PageHead } from '../components/ui'
import { getContent } from '../lib/content'
import { useData } from '../lib/data'
import { useRoute } from '../lib/route'
import { itemText, matches } from '../lib/select'
import type { Model } from '../lib/types'

interface Hit { type: string; title: string; detail: string; href: string; text: string }

export default function Search() {
  const { params } = useRoute()
  const q = params.get('q')?.trim() ?? ''
  const agents = use(getContent('agents'))
  const evals = use(getContent('evaltools'))
  const { benchmarks } = use(getContent('benchmarks'))
  const projects = use(getContent('projects'))
  const repos = use(getContent('repos'))
  const voice = use(getContent('voice'))
  const { data: items } = useItems()
  const { data: models } = useData<Model[]>('models.json')
  const all: Hit[] = [
    ...(items ?? []).map((i) => ({ type: i.kind === 'paper' ? 'Paper' : 'Update', title: i.headline, detail: i.what, href: i.url, text: itemText(i) })),
    ...(models ?? []).map((m) => ({ type: 'Model', title: m.name, detail: `${m.org}. ${m.type ?? m.mode ?? ''}`, href: `#/models?mq=${encodeURIComponent(m.name)}${m.tracked ? '' : '&all=1'}`, text: `${m.name} ${m.id} ${m.org} ${m.type ?? ''}` })),
    ...agents.items.map((a) => ({ type: 'Agent', title: a.name, detail: a.what, href: `#/agents/${a.id}`, text: `${a.name} ${a.developer} ${a.category} ${a.what} ${a.different} ${a.architecture}` })),
    ...agents.concepts.map((c) => ({ type: 'Agent concept', title: c.name, detail: c.summary, href: '#/agents?tab=concepts', text: `${c.name} ${c.summary}` })),
    ...evals.items.map((t) => ({ type: 'Evaluation tool', title: t.name, detail: t.evaluates, href: `#/evaluation/${t.id}`, text: `${t.name} ${t.maker} ${t.evaluates} ${t.metrics.join(' ')}` })),
    ...evals.concepts.map((c) => ({ type: 'Evaluation concept', title: c.name, detail: c.question, href: '#/evaluation?tab=concepts', text: `${c.name} ${c.question} ${c.measure}` })),
    ...benchmarks.map((b) => ({ type: 'Benchmark', title: b.name, detail: b.measures, href: '#/benchmarks?tab=guide', text: `${b.name} ${b.measures} ${b.method}` })),
    ...projects.map((p) => ({ type: 'Project', title: p.title, detail: p.objective, href: `#/build/${p.id}`, text: `${p.title} ${p.objective} ${p.tech.join(' ')} ${p.tags.join(' ')}` })),
    ...repos.map((r) => ({ type: 'Repository', title: r.repo, detail: r.why, href: `https://github.com/${r.repo}`, text: `${r.repo} ${r.org} ${r.why}` })),
    ...voice.providers.map((p) => ({ type: 'Voice', title: p.name, detail: p.detail, href: '#/voice?tab=providers', text: `${p.name} ${p.maker} ${p.category} ${p.detail}` })),
  ]
  const hits = q ? all.filter((h) => matches(h.text, q)).sort((a, b) => Number(matches(b.title, q)) - Number(matches(a.title, q))) : []
  return (
    <>
      <PageHead title={q ? `Results for "${q}"` : 'Search'} intro={q ? `${hits.length} ${hits.length === 1 ? 'match' : 'matches'} across updates, models, agents, tools, papers and projects.` : 'Type in the search box above.'} />
      {q && hits.length === 0 && <Empty title="No match">Try a shorter word or a company name.</Empty>}
      <ul className="space-y-2">
        {hits.slice(0, 60).map((h, i) => (
          <li key={`${h.href}${h.title}${i}`}>
            <Card className="py-3">
              <Badge>{h.type}</Badge>
              <p className="mt-1">{h.href.startsWith('#') ? <a href={h.href} className="font-medium text-accent hover:underline">{h.title}</a> : <Ext href={h.href} className="font-medium">{h.title}</Ext>}</p>
              <p className="line-clamp-2 max-w-[80ch] text-muted">{h.detail}</p>
            </Card>
          </li>
        ))}
      </ul>
      {hits.length > 60 && <p className="mt-3 text-muted">Showing the first 60. Add a word to narrow the search.</p>}
    </>
  )
}
