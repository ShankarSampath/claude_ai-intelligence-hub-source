import { use } from 'react'
import { ItemFeed, useItems } from '../components/ItemFeed'
import { Badge, Button, Card, Code, Ext, Fields, List, MatrixTable, PageHead, SaveButton, Segmented, Table, Time, useNow } from '../components/ui'
import { getContent } from '../lib/content'
import { useData } from '../lib/data'
import { setParams, useRoute } from '../lib/route'
import { toggleStudied, useStore } from '../lib/store'
import { ago } from '../lib/time'
import type { EvalTool, Versions } from '../lib/types'
import { Back, NotFound } from './shared'

function Detail({ tool, all }: { tool: EvalTool; all: EvalTool[] }) {
  const { data: versions } = useData<Versions>('versions.json')
  const { studied } = useStore()
  const now = useNow()
  const release = tool.package ? versions?.[tool.package] : undefined
  const key = `tool:${tool.id}`
  return (
    <div className="space-y-4">
      <Back href="#/evaluation?tab=tools" label="All evaluation tools" />
      <Card className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold">{tool.name}</h1>
            <p className="text-muted">{tool.maker}</p>
          </div>
          <div className="flex gap-1.5">
            <Button pressed={Boolean(studied[key])} onClick={() => toggleStudied(key)}>{studied[key] ? 'Studied' : 'Mark as studied'}</Button>
            <SaveButton id={key} item={{ title: tool.name, url: `#/evaluation/${tool.id}`, type: 'Evaluation tool' }} />
          </div>
        </div>
        <Fields
          rows={[
            ['What it evaluates', tool.evaluates],
            ['How it works', tool.how],
            ['Metrics', <List items={tool.metrics} />],
            ['Architecture', tool.architecture],
            ['Strengths', <List items={tool.strengths} />],
            ['Limitations', <List items={tool.limitations} />],
            ['Alternatives', tool.alternatives.map((id) => {
              const other = all.find((t) => t.id === id)
              return other ? <a key={id} href={`#/evaluation/${id}`} className="mr-4 text-accent hover:underline">{other.name}</a> : <span key={id} className="mr-4">{id}</span>
            })],
            ['Status', tool.status],
            ['Latest release', release ? <><Ext href={release.url}>{release.version}</Ext>{release.released && ` (${ago(release.released, now)})`}</> : null],
            ['Links', <><Ext href={tool.docs} className="mr-4">Documentation</Ext>{tool.repo && <Ext href={tool.repo}>Repository</Ext>}</>],
          ]}
        />
      </Card>
      <Card className="space-y-3">
        <h2 className="font-semibold">Integration example</h2>
        {tool.install && <Code code={tool.install} label="install command" />}
        <Code code={tool.integration.code} label={`${tool.name} example`} />
        <p className="text-xs text-muted">Adapted from the project&apos;s documentation and not run by this site. APIs change, so check the docs first.</p>
      </Card>
      <Card><h2 className="mb-1 font-semibold">Exercise</h2><p className="max-w-[80ch] leading-relaxed">{tool.exercise}</p></Card>
      <p className="text-xs text-muted">Reviewed <Time iso={tool.checked} />.</p>
    </div>
  )
}

export default function Evaluation() {
  const content = use(getContent('evaltools'))
  const items = useItems()
  const { studied } = useStore()
  const { sub, params } = useRoute()
  if (sub) {
    const tool = content.items.find((t) => t.id === sub)
    return tool ? <Detail tool={tool} all={content.items} /> : <NotFound what="tool" back="#/evaluation?tab=tools" />
  }
  const tab = params.get('tab') ?? 'concepts'
  return (
    <>
      <PageHead title="Evaluation engineering" intro="The concepts, tools and news you need to measure whether AI systems actually work." section="evaluation" reviewed={content.checked} />
      <div className="mb-4"><Segmented label="View" value={tab} onChange={(v) => setParams({ tab: v })} options={[['concepts', 'Concepts'], ['tools', 'Tools'], ['matrix', 'Compare tools'], ['news', 'Evaluation news']]} /></div>
      {tab === 'concepts' && (
        <div className="grid gap-3 md:grid-cols-2">
          {content.concepts.map((c) => {
            const key = `concept:${c.id}`
            return (
              <Card key={c.id} id={c.id} className="flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-semibold">{c.name}</h2>
                  <Button pressed={Boolean(studied[key])} onClick={() => toggleStudied(key)} label={`Mark ${c.name} as studied`}>{studied[key] ? 'Studied' : 'Study'}</Button>
                </div>
                <p className="leading-relaxed">{c.question}</p>
                <p><span className="text-muted">Measure:</span> {c.measure}</p>
                <p><span className="text-muted">Common mistake:</span> {c.pitfall}</p>
              </Card>
            )
          })}
        </div>
      )}
      {tab === 'tools' && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {content.items.map((t) => (
            <Card key={t.id} className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold"><a href={`#/evaluation/${t.id}`} className="hover:underline">{t.name}</a></h2>
                <Badge tone={t.status === 'Active' ? 'neutral' : 'warn'}>{t.status}</Badge>
              </div>
              <p className="flex-1 leading-relaxed">{t.evaluates}</p>
              <p className="text-[13px] text-muted">{t.strengths[0]}</p>
            </Card>
          ))}
        </div>
      )}
      {tab === 'matrix' && (
        <div className="space-y-6">
          <MatrixTable caption="Evaluation tool features" columns={content.matrix_columns} note={content.matrix_note} rows={content.items.map((t) => ({ id: t.id, name: t.name, sub: t.maker, href: `#/evaluation/${t.id}`, matrix: t.matrix }))} />
          <Table caption="When to choose which tool" head={['Tool', 'Choose it for', 'Main limit']}>
            {content.items.map((t) => (
              <tr key={t.id} className="border-t border-line align-top">
                <th scope="row" className="sticky left-0 bg-surface px-3 py-2 text-left font-medium">{t.name}</th>
                <td className="min-w-52 px-3 py-2">{t.strengths[0]}</td>
                <td className="min-w-52 px-3 py-2 text-muted">{t.limitations[0]}</td>
              </tr>
            ))}
          </Table>
        </div>
      )}
      {tab === 'news' && <ItemFeed items={(items.data ?? []).filter((i) => i.kind === 'eval' || i.relevance.eval.score >= 7)} />}
    </>
  )
}
