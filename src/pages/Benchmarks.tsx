import { use } from 'react'
import { RecordChart, ScoreChart } from '../components/charts'
import { Badge, Card, Ext, Fields, LoadError, Loading, PageHead, Segmented, Select, Table, Time } from '../components/ui'
import { getContent } from '../lib/content'
import { useData } from '../lib/data'
import { setParams, useRoute } from '../lib/route'
import type { Score, SweBench } from '../lib/types'

function Leaderboard() {
  const { data, error, loading, retry } = useData<SweBench>('swebench.json')
  const { params } = useRoute()
  if (loading) return <Loading what="the leaderboard" />
  if (!data) return <LoadError what="leaderboard" error={error ?? 'no data'} retry={retry} hasData={false} />
  const name = params.get('board') && data[params.get('board')!] ? params.get('board')! : 'Verified'
  const board = data[name]!
  const same = params.get('rows') === 'same' && board.same_harness.length > 0
  const rows = same ? board.same_harness : board.top
  return (
    <div className="space-y-4">
      {error && <LoadError what="leaderboard" error={error} retry={retry} hasData />}
      <div className="flex flex-wrap items-end gap-3">
        <Select label="SWE-bench board" value={name} onChange={(v) => setParams({ board: v, rows: undefined })} options={Object.keys(data).sort().map((b): [string, string] => [b, b])} />
        {board.same_harness.length > 0 && <Segmented label="Entries" value={same ? 'same' : 'top'} onChange={(v) => setParams({ rows: v })} options={[['top', 'All systems'], ['same', 'Same harness only']]} />}
      </div>
      <Card className="space-y-2">
        <h2 className="font-semibold">Best score over time, SWE-bench {name}</h2>
        <RecordChart key={name} points={board.history} until={board.latest} label={`SWE-bench ${name}`} />
        <p className="max-w-[80ch] text-xs leading-relaxed text-muted">
          {board.submissions} submissions. The newest is dated <Time iso={board.latest} />, so this board does not show current models. Entries use different agents and different numbers of attempts, so progress here mixes better models with better harnesses.
        </p>
      </Card>
      <Table caption={`Top entries on SWE-bench ${name}`} head={['System', 'Solved', 'Date', 'Harness', 'Attempts', 'Run cost']}>
        {rows.map((r) => (
          <tr key={`${r.name}${r.date}`} className="border-t border-line">
            <th scope="row" className="sticky left-0 max-w-64 bg-surface px-3 py-2 text-left font-medium">{r.url ? <Ext href={r.url} className="text-ink">{r.name}</Ext> : r.name}<span className="block text-xs font-normal text-muted">{r.org}</span></th>
            <td className="px-3 py-2 tabular-nums">{r.score}%</td>
            <td className="px-3 py-2"><Time iso={r.date} /></td>
            <td className="px-3 py-2">{r.harness ?? 'Own agent'}</td>
            <td className="px-3 py-2">{r.attempts ?? 'Not stated'}</td>
            <td className="px-3 py-2 tabular-nums">{r.cost ? `$${r.cost.toFixed(0)}` : 'Not stated'}</td>
          </tr>
        ))}
      </Table>
      <p className="text-xs text-muted">Source: <Ext href="https://www.swebench.com/">swebench.com</Ext>. &quot;Same harness&quot; lists only runs with mini-SWE-agent, which makes models easier to compare.</p>
    </div>
  )
}

export default function Benchmarks() {
  const { checked, benchmarks, scores } = use(getContent('benchmarks'))
  const { params } = useRoute()
  const tab = params.get('tab') ?? 'results'
  const only = params.get('benchmark') ?? ''
  const withScores = benchmarks.filter((b) => scores.some((s) => s.benchmark === b.id))
  return (
    <>
      <PageHead title="Benchmark tracker" intro="What each benchmark measures, what it misses and the latest results we could verify. Versions are never mixed in one chart." section="benchmarks" reviewed={checked} />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Segmented label="View" value={tab} onChange={(v) => setParams({ tab: v })} options={[['results', 'Published results'], ['history', 'SWE-bench history'], ['guide', 'Benchmark guide']]} />
        {tab === 'results' && <Select label="Benchmark" value={only} onChange={(v) => setParams({ benchmark: v })} options={[['', 'All'], ...withScores.map((b): [string, string] => [b.id, b.name])]} />}
      </div>
      {tab === 'results' && (
        <div className="space-y-6">
          {withScores.filter((b) => !only || b.id === only).map((b) => {
            const groups = Object.values(Object.groupBy(scores.filter((s) => s.benchmark === b.id), (s) => s.group)) as Score[][]
            return (
              <section key={b.id} className="space-y-2">
                <h2 className="text-base font-semibold">{b.name}</h2>
                <p className="max-w-[80ch] text-muted">{b.measures} {b.limits}</p>
                <div className="grid items-start gap-3 lg:grid-cols-2">{groups.map((g) => <Card key={g[0]!.group}><ScoreChart scores={g} name={b.name} /></Card>)}</div>
              </section>
            )
          })}
        </div>
      )}
      {tab === 'history' && <Leaderboard />}
      {tab === 'guide' && (
        <div className="space-y-3">
          {benchmarks.map((b) => (
            <Card key={b.id} className="space-y-3">
              <div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold">{b.name}</h2>{b.status && <Badge>{b.status}</Badge>}</div>
              <Fields rows={[['What it measures', b.measures], ['How it works', b.method], ['Limitations', b.limits], ['Source', <Ext href={b.url}>{new URL(b.url).hostname}</Ext>]]} />
            </Card>
          ))}
        </div>
      )}
    </>
  )
}
