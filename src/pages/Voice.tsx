import { use } from 'react'
import { ItemFeed, useItems } from '../components/ItemFeed'
import { Badge, Card, Code, Ext, PageHead, Segmented, Select, Table } from '../components/ui'
import { getContent } from '../lib/content'
import { setParams, useRoute } from '../lib/route'

export default function Voice() {
  const v = use(getContent('voice'))
  const items = useItems()
  const { params } = useRoute()
  const tab = params.get('tab') ?? 'concepts'
  const cat = params.get('category') ?? ''
  const open = params.get('open') ?? ''
  const providers = v.providers.filter((p) => (!cat || p.category === cat) && (!open || p.open === (open === 'yes')))
  return (
    <>
      <PageHead title="Voice AI" intro="Speech recognition, synthesis and real-time voice agents, and how to test them in a way others can repeat." section="voice" reviewed={v.checked} />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Segmented label="View" value={tab} onChange={(t) => setParams({ tab: t })} options={[['concepts', 'Concepts'], ['providers', 'Providers and models'], ['testing', 'How to test'], ['news', 'Voice news']]} />
        {tab === 'providers' && (
          <>
            <Select label="Category" value={cat} onChange={(c) => setParams({ category: c })} options={[['', 'All'], ...[...new Set(v.providers.map((p) => p.category))].map((c): [string, string] => [c, c])]} />
            <Select label="Openness" value={open} onChange={(o) => setParams({ open: o })} options={[['', 'All'], ['yes', 'Open'], ['no', 'Proprietary']]} />
          </>
        )}
      </div>
      {tab === 'concepts' && (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {v.concepts.map((c) => (
            <Card key={c.name}>
              <h2 className="mb-1 font-semibold">{c.name}</h2>
              <p className="leading-relaxed">{c.summary}</p>
              <p className="mt-2"><span className="text-muted">Measure:</span> {c.measure}</p>
            </Card>
          ))}
        </div>
      )}
      {tab === 'providers' && (
        <div className="space-y-2">
          <Table caption="Voice providers and models" head={['Name', 'Category', 'Licence', 'Details', 'Source']}>
            {providers.map((p) => (
              <tr key={p.name} className="border-t border-line align-top">
                <th scope="row" className="sticky left-0 bg-surface px-3 py-2 text-left font-medium">{p.name}<span className="block text-xs font-normal text-muted">{p.maker}</span></th>
                <td className="px-3 py-2 whitespace-nowrap">{p.category}</td>
                <td className="px-3 py-2"><Badge tone={p.open ? 'accent' : 'neutral'}>{p.open ? 'Open' : 'Proprietary'}</Badge></td>
                <td className="min-w-64 px-3 py-2">{p.detail}</td>
                <td className="px-3 py-2 whitespace-nowrap"><Ext href={p.source}>{p.source_name}</Ext></td>
              </tr>
            ))}
          </Table>
          <p className="text-xs text-muted">Figures marked MarkTechPost are second hand. They come from different test conditions, so do not rank providers with them.</p>
        </div>
      )}
      {tab === 'testing' && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Card>
            <h2 className="mb-3 font-semibold">A repeatable test protocol</h2>
            <ol className="space-y-3">
              {v.protocol.map((s, i) => (
                <li key={s.title} className="flex gap-3">
                  <span className="font-medium text-muted tabular-nums">{i + 1}</span>
                  <div><p className="font-medium">{s.title}</p><p className="leading-relaxed text-muted">{s.detail}</p></div>
                </li>
              ))}
            </ol>
          </Card>
          <Card className="space-y-3">
            <h2 className="font-semibold">{v.example.title}</h2>
            <Code code={v.example.code} label="test case" />
            <p className="text-xs text-muted">An illustrative format written for this site, not the schema of an existing tool.</p>
            <a href="#/build/voice-tests" className="font-medium text-accent hover:underline">Build the voice testing platform</a>
          </Card>
        </div>
      )}
      {tab === 'news' && <ItemFeed items={(items.data ?? []).filter((i) => i.kind === 'voice' || i.relevance.voice.score >= 6)} />}
    </>
  )
}
