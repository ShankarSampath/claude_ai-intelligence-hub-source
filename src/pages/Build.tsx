import { use } from 'react'
import { Badge, Card, Empty, Ext, Fields, Flow, List, PageHead, SaveButton, Select } from '../components/ui'
import { getContent } from '../lib/content'
import { setParams, useRoute } from '../lib/route'
import { nextProject } from '../lib/select'
import { toggleStep, useStore } from '../lib/store'
import type { Project } from '../lib/types'
import { Back, NotFound } from './shared'

function Progress({ done, total }: { done: number; total: number }) {
  return (
    <div className="flex items-center gap-2 text-xs text-muted">
      <div role="progressbar" aria-label="Steps done" aria-valuenow={done} aria-valuemin={0} aria-valuemax={total} className="h-1.5 w-24 overflow-hidden rounded-full bg-raised">
        <div className="h-full rounded-full bg-series" style={{ width: `${(done / total) * 100}%` }} />
      </div>
      {done} of {total} steps
    </div>
  )
}

function Detail({ project: p }: { project: Project }) {
  const done = useStore().projects[p.id] ?? []
  return (
    <div className="space-y-4">
      <Back href="#/build" label="All projects" />
      <Card className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            <h1 className="text-lg font-semibold">{p.title}</h1>
            <p className="max-w-[80ch]">{p.objective}</p>
            <div className="flex flex-wrap items-center gap-2"><Badge>{p.difficulty}</Badge><Badge>{p.hours} hours</Badge><Progress done={done.length} total={p.steps.length} /></div>
          </div>
          <SaveButton id={`project:${p.id}`} item={{ title: p.title, url: `#/build/${p.id}`, type: 'Project' }} />
        </div>
        <Flow label="Architecture" steps={p.architecture} />
        <div>
          <h2 className="mb-2 font-semibold">Steps</h2>
          <ol className="space-y-2">
            {p.steps.map((s, i) => (
              <li key={s}>
                <label className="flex max-w-[80ch] cursor-pointer items-start gap-2.5">
                  <input type="checkbox" checked={done.includes(i)} onChange={() => toggleStep(p.id, i)} className="mt-0.5 size-4 shrink-0 accent-(--accent)" />
                  <span className={done.includes(i) ? 'text-muted line-through' : ''}>{s}</span>
                </label>
              </li>
            ))}
          </ol>
        </div>
        <Fields
          rows={[
            ['Technologies', p.tech.join(', ')],
            ['Expected output', p.output],
            ['You are done when', <List items={p.criteria} />],
            ['References', p.references.map((r) => <Ext key={r.url} href={r.url} className="mr-4">{r.name}</Ext>)],
          ]}
        />
      </Card>
    </div>
  )
}

export default function Build() {
  const projects = use(getContent('projects'))
  const { sub, params } = useRoute()
  const { projects: progress } = useStore()
  if (sub) {
    const project = projects.find((p) => p.id === sub)
    return project ? <Detail project={project} /> : <NotFound what="project" back="#/build" />
  }
  const level = params.get('level') ?? ''
  const topic = params.get('topic') ?? ''
  const next = nextProject(projects, progress)
  const list = projects.filter((p) => (!level || p.difficulty === level) && (!topic || p.tags.includes(topic)))
  return (
    <>
      <PageHead title="What should I build?" intro="Portfolio projects that prove agent and evaluation skills. Times are estimates for someone who writes Python comfortably." />
      {next && (
        <Card className="mb-5 space-y-2 border-accent">
          <p className="text-xs font-medium text-accent">{progress[next.id]?.length ? 'Continue' : 'Start here'}</p>
          <h2 className="font-semibold"><a href={`#/build/${next.id}`} className="hover:underline">{next.title}</a></h2>
          <p>Next step: {next.steps.find((_, i) => !progress[next.id]?.includes(i))}</p>
        </Card>
      )}
      <div className="mb-4 flex flex-wrap gap-3">
        <Select label="Difficulty" value={level} onChange={(v) => setParams({ level: v })} options={[['', 'All'], ['Beginner', 'Beginner'], ['Intermediate', 'Intermediate'], ['Advanced', 'Advanced']]} />
        <Select label="Topic" value={topic} onChange={(v) => setParams({ topic: v })} options={[['', 'All'], ...[...new Set(projects.flatMap((p) => p.tags))].sort().map((t): [string, string] => [t, t.replace(/-/g, ' ')])]} />
      </div>
      {list.length === 0 && <Empty title="No project matches these filters" />}
      <div className="grid gap-3 md:grid-cols-2">
        {list.map((p) => (
          <Card key={p.id} className="flex flex-col gap-2">
            <h2 className="font-semibold"><a href={`#/build/${p.id}`} className="hover:underline">{p.title}</a></h2>
            <p className="flex-1 leading-relaxed">{p.objective}</p>
            <div className="flex flex-wrap items-center gap-2"><Badge>{p.difficulty}</Badge><Badge>{p.hours} hours</Badge><Progress done={progress[p.id]?.length ?? 0} total={p.steps.length} /></div>
          </Card>
        ))}
      </div>
    </>
  )
}
