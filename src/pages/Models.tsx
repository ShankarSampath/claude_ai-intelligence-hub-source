import { use, useState } from 'react'
import { ItemFeed, useItems } from '../components/ItemFeed'
import { Bars, ScoreChart } from '../components/charts'
import { Badge, Button, Card, cx, Empty, Ext, Loading, LoadError, Notice, PageHead, Segmented, Select, Table, Time } from '../components/ui'
import { getContent } from '../lib/content'
import { useData } from '../lib/data'
import { setParams, useRoute } from '../lib/route'
import { hasScore, matches } from '../lib/select'
import type { Model, Score } from '../lib/types'

const CAPS: [string, string][] = [
  ['reasoning', 'Reasoning'], ['tools', 'Tool calling'], ['vision', 'Images'], ['video_in', 'Video'], ['audio_in', 'Audio in'], ['audio_out', 'Audio out'],
  ['computer_use', 'Computer use'], ['structured', 'Structured output'], ['caching', 'Prompt caching'], ['web_search', 'Web search'],
]
const DIMENSIONS: [string, string][] = [
  ['agentic', 'Agent work'], ['coding', 'Coding'], ['reasoning', 'Reasoning'], ['math', 'Maths'], ['long-context', 'Long context'],
  ['multimodal', 'Multimodal'], ['speed', 'Speed'], ['cost', 'Cost'], ['reliability', 'Reliability'], ['voice', 'Voice'],
]
const tokens = (n: number | null) => (n ? (n >= 1e6 ? `${+(n / 1e6).toFixed(2)}M` : `${Math.round(n / 1000)}K`) : 'Not stated')
const money = (n: number | null) => (n === null ? 'Not stated' : `$${n}`)
const capNames = (m: Model) => CAPS.filter(([c]) => m.caps.includes(c)).map(([, l]) => l)

function Compare({ models }: { models: Model[] }) {
  const rows: [string, (m: Model) => React.ReactNode][] = [
    ['Company', (m) => m.org],
    ['Released', (m) => (m.released ? <Time iso={m.released} /> : 'Not stated')],
    ['Type', (m) => m.type ?? m.mode ?? 'Not stated'],
    ['Licence', (m) => m.license ?? 'Not stated'],
    ['Input limit', (m) => tokens(m.context)],
    ['Output limit', (m) => tokens(m.max_output)],
    ['Input price / 1M', (m) => money(m.price_in)],
    ['Cached input / 1M', (m) => money(m.price_cached)],
    ['Output price / 1M', (m) => money(m.price_out)],
    ['Listed capabilities', (m) => capNames(m).join(', ') || 'None listed'],
    ['Notes', (m) => m.notes ?? ''],
  ]
  return (
    <Table caption="Side by side comparison" head={['', ...models.map((m) => m.name)]}>
      {rows.map(([label, cell]) => (
        <tr key={label} className="border-t border-line align-top">
          <th scope="row" className="sticky left-0 bg-surface px-3 py-2 text-left font-medium whitespace-nowrap">{label}</th>
          {models.map((m) => <td key={m.id} className="min-w-40 px-3 py-2">{cell(m)}</td>)}
        </tr>
      ))}
    </Table>
  )
}

function Lens({ models }: { models: Model[] }) {
  const { benchmarks, scores } = use(getContent('benchmarks'))
  const { params } = useRoute()
  const dim = params.get('by') ?? 'agentic'
  const groups = Object.values(Object.groupBy(scores.filter((s) => s.dimension.includes(dim)), (s) => s.group)) as Score[][]
  const scored = new Set(groups.flat().map((s) => s.model))
  const missing = models.filter((m) => !hasScore(m, scored))
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">Published results by ability</h2>
      <p className="max-w-[80ch] text-muted">
        No model is best at everything. Each chart shows one benchmark version from one publication, so bars in different charts cannot be compared. Vendors usually choose tests that suit them.
      </p>
      <Segmented label="Ability" value={dim} onChange={(v) => setParams({ by: v })} options={DIMENSIONS} />
      {groups.length === 0 && <Empty title="No verified result for this ability" />}
      <div className="grid gap-3 lg:grid-cols-2">
        {groups.map((g) => (
          <Card key={g[0]!.group}><ScoreChart scores={g} name={benchmarks.find((b) => b.id === g[0]!.benchmark)?.name ?? g[0]!.benchmark} /></Card>
        ))}
      </div>
      {missing.length > 0 && (
        <p className="max-w-[80ch] text-[13px] text-muted">
          <span className="font-medium text-ink">Evidence gap.</span> We found no result here for {missing.map((m) => m.name).join(', ')}. That means unknown, not weak.
        </p>
      )}
    </section>
  )
}

export default function Models() {
  const { data, error, loading, retry } = useData<Model[]>('models.json')
  const items = useItems()
  const { params } = useRoute()
  const [chosen, setChosen] = useState<string[]>([])
  const get = (k: string) => params.get(k) ?? ''
  const tab = get('tab') || 'compare'
  const all = data ?? []
  const scope = get('all') === '1' ? all : all.filter((m) => m.tracked)
  const list = scope
    .filter((m) => (!get('mq') || matches(`${m.name} ${m.id} ${m.org} ${m.type ?? ''}`, get('mq'))) && (!get('maker') || m.org === get('maker')) && (!get('cap') || m.caps.includes(get('cap'))) &&
      (!get('licence') || (m.license !== undefined && (m.license === 'Proprietary') === (get('licence') === 'closed'))))
    .sort((a, b) => {
      const s = get('order')
      if (s === 'price') return (a.price_out ?? Infinity) - (b.price_out ?? Infinity)
      if (s === 'context') return (b.context ?? 0) - (a.context ?? 0)
      return (b.released ?? '').localeCompare(a.released ?? '') || a.org.localeCompare(b.org) || a.name.localeCompare(b.name)
    })
  const picked = all.filter((m) => chosen.includes(m.id))
  const priced = all.filter((m) => m.tracked && m.price_out !== null).sort((a, b) => a.price_out! - b.price_out!)
  return (
    <>
      <PageHead title="Model intelligence" intro="Current models, what they cost and what has been measured. Prices and limits come from the open LiteLLM registry. Release dates link to their source." section="models" />
      <div className="mb-4"><Segmented label="View" value={tab} onChange={(v) => setParams({ tab: v })} options={[['compare', 'Compare'], ['results', 'Results by ability'], ['news', 'Model news']]} /></div>
      {error && <div className="mb-4"><LoadError what="model" error={error} retry={retry} hasData={all.length > 0} /></div>}
      {loading && <Loading what="models" />}
      {tab === 'news' && <ItemFeed items={items.data ?? []} kinds={['model']} />}
      {tab === 'results' && !loading && <Lens models={all.filter((m) => m.tracked)} />}
      {tab === 'compare' && all.length > 0 && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-1 basis-40 flex-col gap-1 text-xs text-muted">
              Find a model
              <input type="search" value={get('mq')} onChange={(e) => setParams({ mq: e.target.value })} className="h-8 rounded-md border border-line bg-surface px-2 text-[13px] text-ink" />
            </label>
            <Select label="Company" value={get('maker')} onChange={(v) => setParams({ maker: v })} options={[['', 'All companies'], ...[...new Set(scope.map((m) => m.org))].sort().map((o): [string, string] => [o, o])]} />
            <Select label="Capability" value={get('cap')} onChange={(v) => setParams({ cap: v })} options={[['', 'Any'], ...CAPS]} />
            <Select label="Licence" value={get('licence')} onChange={(v) => setParams({ licence: v })} options={[['', 'Any'], ['open', 'Open weights'], ['closed', 'Proprietary']]} />
            <Select label="Sort" value={get('order')} onChange={(v) => setParams({ order: v })} options={[['', 'Newest'], ['price', 'Lowest output price'], ['context', 'Largest input limit']]} />
            <label className="flex h-8 items-center gap-1.5 text-[13px]">
              <input type="checkbox" className="size-4 accent-(--accent)" checked={get('all') === '1'} onChange={(e) => setParams({ all: e.target.checked ? '1' : undefined })} />
              Show all {all.length} registry entries
            </label>
          </div>
          {get('all') === '1' && <Notice tone="warn">Entries without a release date come straight from the registry. Nobody has checked them against the provider&apos;s page.</Notice>}
          {picked.length > 0 && (
            <section className="space-y-2">
              <div className="flex items-center justify-between"><h2 className="text-base font-semibold">Side by side</h2><Button onClick={() => setChosen([])}>Clear</Button></div>
              <Compare models={picked} />
            </section>
          )}
          <Table caption="Models" head={['Model', 'Released', 'Type', 'Licence', 'Input limit', 'Price in / out per 1M', 'Listed capabilities']}>
            {list.map((m) => {
              const on = chosen.includes(m.id)
              return (
                <tr key={m.id} className={cx('border-t border-line align-top', on && 'bg-accent-soft')}>
                  <th scope="row" className={cx('sticky left-0 px-3 py-2 text-left font-medium', on ? 'bg-accent-soft' : 'bg-surface')}>
                    <label className="flex cursor-pointer items-start gap-2">
                      <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-(--accent)" checked={on} disabled={!on && chosen.length >= 4} aria-label={`Compare ${m.name}`}
                        onChange={() => setChosen(on ? chosen.filter((c) => c !== m.id) : [...chosen, m.id])} />
                      <span>{m.name}<span className="block text-xs font-normal text-muted">{m.org}</span></span>
                    </label>
                  </th>
                  <td className="px-3 py-2 whitespace-nowrap">{m.released && m.release_source ? <Ext href={m.release_source}><Time iso={m.released} /></Ext> : <span className="text-muted">Not stated</span>}</td>
                  <td className="px-3 py-2">{m.type ?? m.mode?.replace('_', ' ')}</td>
                  <td className="px-3 py-2">{m.license ? <>{m.license}{m.weights && <> (<Ext href={m.weights}>weights</Ext>)</>}</> : <span className="text-muted">Not stated</span>}</td>
                  <td className="px-3 py-2 tabular-nums">{tokens(m.context)}</td>
                  <td className="px-3 py-2 whitespace-nowrap tabular-nums">{m.price_in === null && m.price_out === null ? <span className="text-muted">Not stated</span> : `${money(m.price_in)} / ${money(m.price_out)}`}</td>
                  <td className="max-w-80 min-w-56 px-3 py-2 text-muted">{capNames(m).join(', ') || 'None listed'}</td>
                </tr>
              )
            })}
          </Table>
          {list.length === 0 && <Empty title="No model matches these filters" />}
          <p className="text-xs text-muted">Tick up to four models to compare them. &quot;Listed&quot; capabilities are what the registry records. They say nothing about quality.</p>
          <Card className="space-y-3">
            <div>
              <h2 className="font-semibold">Output price per million tokens</h2>
              <p className="text-xs text-muted">Reviewed models with a listed price, cheapest first. Real cost also depends on how many tokens a model uses for the task.</p>
            </div>
            <Bars label="Output price per million tokens" bars={priced.map((m) => ({ label: m.name, value: m.price_out!, detail: `${m.name}: ${money(m.price_in)} in, ${money(m.price_out)} out` }))} format={(n) => `$${n}`} />
          </Card>
          <p><Badge>Tip</Badge> Test the two or three candidates on your own data. <a className="text-accent hover:underline" href="#/build/model-compare">Here is a project for that.</a></p>
        </div>
      )}
    </>
  )
}
