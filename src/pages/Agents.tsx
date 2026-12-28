import { use } from 'react'
import { ItemFeed, useItems } from '../components/ItemFeed'
import { Badge, Button, Card, Code, Ext, Fields, Flow, List, MatrixTable, PageHead, SaveButton, Segmented, Select, Time, useNow } from '../components/ui'
import { getContent } from '../lib/content'
import { useData } from '../lib/data'
import { setParams, useRoute } from '../lib/route'
import { toggleStudied, useStore } from '../lib/store'
import { ago } from '../lib/time'
import type { Agent, Versions } from '../lib/types'
import { Back, NotFound } from './shared'

function Detail({ agent }: { agent: Agent }) {
  const { data: versions } = useData<Versions>('versions.json')
  const { studied } = useStore()
  const now = useNow()
  const release = agent.package ? versions?.[agent.package] : undefined
  const key = `agent:${agent.id}`
  return (
    <div className="space-y-4">
      <Back href="#/agents" label="All agents" />
      <Card className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold">{agent.name}</h1>
            <p className="text-muted">{agent.developer}, {agent.category.toLowerCase()}</p>
          </div>
          <div className="flex gap-1.5">
            <Button pressed={Boolean(studied[key])} onClick={() => toggleStudied(key)}>{studied[key] ? 'Studied' : 'Mark as studied'}</Button>
            <SaveButton id={key} item={{ title: agent.name, url: `#/agents/${agent.id}`, type: 'Agent' }} />
          </div>
        </div>
        <Flow label="Workflow" steps={agent.workflow} />
        <Fields
          rows={[
            ['What it does', agent.what],
            ['Problem it solves', agent.problem],
            ['Architecture', agent.architecture],
            ['What is different', agent.different],
            ['Models', agent.models],
            ['Integrations', agent.integrations],
            ['Strengths', <List items={agent.strengths} />],
            ['Weaknesses', <List items={agent.weaknesses} />],
            ['Good uses', <List items={agent.use_cases} />],
            ['Status', agent.status],
            ['Latest release', release ? <><Ext href={release.url}>{release.version}</Ext>{release.released && ` (${ago(release.released, now)})`}</> : null],
            ['Links', <><Ext href={agent.repo} className="mr-4">Repository</Ext><Ext href={agent.docs}>Documentation</Ext></>],
          ]}
        />
        {agent.install && <Code code={agent.install} label="install command" />}
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">Beginner project: {agent.project.title}</h2>
        <List ordered items={agent.project.steps} />
      </Card>
      <p className="text-xs text-muted">Reviewed <Time iso={agent.checked} /> from the project&apos;s documentation and README. The code has not been run by this site.</p>
    </div>
  )
}

export default function Agents() {
  const content = use(getContent('agents'))
  const items = useItems()
  const { sub, params } = useRoute()
  if (sub) {
    const agent = content.items.find((a) => a.id === sub)
    return agent ? <Detail agent={agent} /> : <NotFound what="agent" back="#/agents" />
  }
  const tab = params.get('tab') ?? 'profiles'
  const cat = params.get('category') ?? ''
  const list = content.items.filter((a) => !cat || a.category === cat)
  return (
    <>
      <PageHead title="Agent intelligence" intro="How the main agent frameworks, coding agents, protocols and memory systems work, and where each one fits." section="agents" reviewed={content.checked} />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Segmented label="View" value={tab} onChange={(v) => setParams({ tab: v })} options={[['profiles', 'Profiles'], ['matrix', 'Comparison'], ['concepts', 'Key ideas'], ['news', 'Agent news']]} />
        {(tab === 'profiles' || tab === 'matrix') && (
          <Select label="Category" value={cat} onChange={(v) => setParams({ category: v })} options={[['', 'All'], ...[...new Set(content.items.map((a) => a.category))].map((c): [string, string] => [c, c])]} />
        )}
      </div>
      {tab === 'profiles' && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((a) => (
            <Card key={a.id} className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold"><a href={`#/agents/${a.id}`} className="hover:underline">{a.name}</a></h2>
                <Badge tone={a.status === 'Active' ? 'neutral' : 'warn'}>{a.status}</Badge>
              </div>
              <p className="text-xs text-muted">{a.developer}, {a.category.toLowerCase()}</p>
              <p className="flex-1 leading-relaxed">{a.what}</p>
              <p className="text-[13px] text-muted">{a.different}</p>
            </Card>
          ))}
        </div>
      )}
      {tab === 'matrix' && (
        <MatrixTable caption="Agent comparison" columns={content.matrix_columns} note={content.matrix_note} rows={list.map((a) => ({ id: a.id, name: a.name, sub: a.category, href: `#/agents/${a.id}`, matrix: a.matrix }))} />
      )}
      {tab === 'concepts' && (
        <div className="grid gap-3 md:grid-cols-2">
          {content.concepts.map((c) => (
            <Card key={c.id}>
              <h2 className="mb-1 font-semibold">{c.name}</h2>
              <p className="leading-relaxed">{c.summary}</p>
              <p className="mt-2 text-muted">In practice: {c.practice}</p>
            </Card>
          ))}
        </div>
      )}
      {tab === 'news' && <ItemFeed items={items.data ?? []} kinds={['agent', 'release']} />}
    </>
  )
}
