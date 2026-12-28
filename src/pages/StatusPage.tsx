import { CircleCheck, CircleDashed, CircleX } from 'lucide-react'
import { Card, Ext, List, Loading, LoadError, PageHead, Table, Time, useNow } from '../components/ui'
import { useData } from '../lib/data'
import { ago } from '../lib/time'
import type { Status } from '../lib/types'

const TIER: Record<string, string> = { official: 'Official', press: 'Press', community: 'Community', data: 'Open data' }

export default function StatusPage() {
  const { data, error, loading, retry } = useData<Status>('status.json')
  const now = useNow()
  const rows = Object.values(data?.sources ?? {}).sort((a, b) => Number(a.ok ?? 0.5) - Number(b.ok ?? 0.5) || a.name.localeCompare(b.name))
  const failing = rows.filter((r) => r.ok === false).length
  return (
    <>
      <PageHead title="Sources and status" intro="Where the data comes from, when each source last worked and what is missing." />
      {error && <LoadError what="status" error={error} retry={retry} hasData={Boolean(data)} />}
      {loading && <Loading what="source status" />}
      {data && (
        <div className="space-y-6">
          <p>Last run: <Time iso={data.generated_at} time /> ({ago(data.generated_at, now)}). {failing === 0 ? 'Every source worked.' : `${failing} of ${rows.length} sources failed.`}</p>
          <Table caption="Data sources" head={['Source', 'Result', 'Last success', 'Type', 'Schedule', 'Details']}>
            {rows.map((s) => (
              <tr key={s.id} className="border-t border-line align-top">
                <th scope="row" className="sticky left-0 bg-surface px-3 py-2 text-left font-medium">{s.url ? <Ext href={s.url} className="text-ink">{s.name}</Ext> : s.name}</th>
                <td className="px-3 py-2 whitespace-nowrap">
                  {s.ok ? <><CircleCheck className="mr-1 inline size-4 text-good" />Working</> : s.ok === null ? <><CircleDashed className="mr-1 inline size-4 text-muted" />Not set up</> : <><CircleX className="mr-1 inline size-4 text-bad" />Failed{s.failures > 1 && ` ${s.failures} times`}</>}
                </td>
                <td className="px-3 py-2">{s.last_success ? <Time iso={s.last_success} time /> : <span className="text-muted">Never</span>}</td>
                <td className="px-3 py-2">{TIER[s.tier] ?? s.tier}</td>
                <td className="px-3 py-2 whitespace-nowrap">{s.schedule === 'frequent' ? 'Every 3 hours' : 'Daily'}</td>
                <td className="min-w-64 px-3 py-2 text-muted">{s.error ?? s.note ?? `${s.count} records`}</td>
              </tr>
            ))}
          </Table>
          <div className="grid gap-3 lg:grid-cols-2">
            <Card>
              <h2 className="mb-2 font-semibold">How to read the labels</h2>
              <List items={[
                'Confirmed: published by the organisation, authors or project itself.',
                'Detected: found automatically in a registry, perhaps before an announcement.',
                'Reported: written by the press or a newsletter.',
                'Community: a discussion or opinion.',
                'Relevance is a score from 0 to 10 for each role. Open the details of an update to see the reason.',
                'Automatic rules never call something a critical breakthrough. Only an edited or AI-assisted review can.',
              ]} />
            </Card>
            <Card>
              <h2 className="mb-2 font-semibold">Known gaps</h2>
              <List items={[
                'Papers with Code no longer runs its own site or API, so code links come from Hugging Face Daily Papers.',
                'The Batch has no official feed that we could find, so it is not collected.',
                'Artificial Analysis and LMArena are linked or cited, not copied. Their data needs a key or has no public API.',
                'Meta, DeepSeek, Qwen, Mistral, xAI and Cohere have no official feed here. Their models appear through the registry, newsletters and manual review.',
              ]} />
            </Card>
          </div>
        </div>
      )}
    </>
  )
}
