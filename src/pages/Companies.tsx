import { use } from 'react'
import { ItemFeed, useItems } from '../components/ItemFeed'
import { Badge, Card, Ext, Loading, PageHead, Table, Time } from '../components/ui'
import { getContent } from '../lib/content'
import { useData } from '../lib/data'
import { useRoute } from '../lib/route'
import { companyArea, type CompanyArea } from '../lib/select'
import type { Model } from '../lib/types'
import { Back, NotFound } from './shared'

const AREAS: CompanyArea[] = ['Models', 'Agent products', 'API and pricing', 'Research', 'Voice', 'Deals', 'Other']

function Detail({ id }: { id: string }) {
  const company = use(getContent('companies')).find((c) => c.id === id)
  const { data: items } = useItems()
  const { data: models } = useData<Model[]>('models.json')
  if (!company) return <NotFound what="company" back="#/companies" />
  const own = (items ?? []).filter((i) => i.org === company.match)
  const listed = (models ?? []).filter((m) => m.org === company.match && m.tracked)
  return (
    <div className="space-y-4">
      <Back href="#/companies" label="All companies" />
      <Card className="space-y-3">
        <h1 className="text-lg font-semibold">{company.name}</h1>
        <p>{company.focus}</p>
        <p className="flex flex-wrap gap-x-4 gap-y-1">{company.links.map((l) => <Ext key={l.url} href={l.url}>{l.name}</Ext>)}</p>
      </Card>
      {listed.length > 0 && (
        <Table caption={`Models from ${company.name}`} head={['Model', 'Released', 'Type', 'Price in / out per 1M']}>
          {listed.map((m) => (
            <tr key={m.id} className="border-t border-line">
              <th scope="row" className="sticky left-0 bg-surface px-3 py-2 text-left font-medium">{m.name}</th>
              <td className="px-3 py-2">{m.released ? <Time iso={m.released} /> : 'Not stated'}</td>
              <td className="px-3 py-2">{m.type}</td>
              <td className="px-3 py-2 tabular-nums">{m.price_out === null ? 'Not stated' : `$${m.price_in} / $${m.price_out}`}</td>
            </tr>
          ))}
        </Table>
      )}
      <Card>
        <h2 className="mb-2 font-semibold">Updates by area, last 60 days</h2>
        <ul className="flex flex-wrap gap-x-5 gap-y-1">
          {AREAS.map((a) => <li key={a}><span className="font-medium tabular-nums">{own.filter((i) => companyArea(i) === a).length}</span> <span className="text-muted">{a}</span></li>)}
        </ul>
        <p className="mt-2 text-xs text-muted">Areas are assigned by simple rules from the headline and topics.</p>
      </Card>
      <ItemFeed items={own} hint={`No update from ${company.name} has been collected in the last 60 days. Use the official links above.`} />
    </div>
  )
}

export default function Companies() {
  const companies = use(getContent('companies'))
  const { data: items, loading } = useItems()
  const { data: models } = useData<Model[]>('models.json')
  const { sub } = useRoute()
  if (sub) return <Detail id={sub} />
  return (
    <>
      <PageHead title="Company intelligence" intro="What each lab is releasing, changing and researching, with official links." section="companies" />
      {loading && <Loading what="company updates" />}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {companies.map((c) => {
          const own = (items ?? []).filter((i) => i.org === c.match).sort((a, b) => b.published.localeCompare(a.published))
          const count = (models ?? []).filter((m) => m.org === c.match && m.tracked).length
          return (
            <Card key={c.id} className="flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold"><a href={`#/companies/${c.id}`} className="hover:underline">{c.name}</a></h2>
                {!c.feed && <Badge title="No official feed was found, so updates come from the model registry, newsletters and manual review.">No official feed</Badge>}
              </div>
              <p className="text-[13px] text-muted">{c.focus}</p>
              <div className="flex-1">
                {own[0] ? (
                  <p className="leading-snug"><Ext href={own[0].url} className="text-ink">{own[0].headline}</Ext><span className="block text-xs text-muted"><Time iso={own[0].published} dateOnly={own[0].date_only} /></span></p>
                ) : (
                  <p className="text-[13px] text-muted">No update collected in the last 60 days.</p>
                )}
              </div>
              <p className="text-xs text-muted">{own.length} {own.length === 1 ? 'update' : 'updates'}, {count} reviewed {count === 1 ? 'model' : 'models'}</p>
            </Card>
          )
        })}
      </div>
    </>
  )
}
