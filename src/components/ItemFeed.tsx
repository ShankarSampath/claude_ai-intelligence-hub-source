import { SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useData } from '../lib/data'
import { setParams, useRoute } from '../lib/route'
import { filterItems, rank } from '../lib/select'
import { useStore } from '../lib/store'
import type { Item, Kind, Status } from '../lib/types'
import { ItemCard } from './ItemCard'
import { Button, Empty, Select, useNow } from './ui'

const PAGE = 15
const CLASSES = ['Critical breakthrough', 'Major release', 'Important update', 'Interesting research', 'Experimental project', 'General industry news']

/** The filterable list used by every section. Filters are kept in the address bar. */
export function ItemFeed({ items, kinds, hint }: { items: Item[]; kinds?: Kind[]; hint?: string }) {
  const { params } = useRoute()
  const { read } = useStore()
  const now = useNow()
  const { data: status } = useData<Status>('status.json')
  const [shown, setShown] = useState(PAGE)
  const get = (k: string) => params.get(k) ?? ''
  const key = params.toString()
  useEffect(() => setShown(PAGE), [key])

  const pool = filterItems(items, { kinds }, {})
  const orgs = [...new Set(pool.map((i) => i.org))].sort()
  const topics = [...new Set(pool.flatMap((i) => i.topics))].sort()
  const found = filterItems(
    pool,
    { q: get('q'), org: get('org'), topic: get('topic'), cls: get('class'), min: Number(get('min')) || 0, from: get('from'), to: get('to'), unread: get('unread') === '1' },
    read,
  )
  const list = get('sort') === 'date' ? [...found].sort((a, b) => b.published.localeCompare(a.published)) : rank(found, now)
  const advanced = ['org', 'topic', 'class', 'min', 'from', 'to'].filter((k) => params.has(k)).length
  const [more, setMore] = useState(advanced > 0)
  const active = ['q', 'org', 'topic', 'class', 'min', 'from', 'to', 'unread'].some((k) => params.has(k))
  const field = 'h-8 rounded-md border border-line bg-surface px-2 text-[13px] text-ink'
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-1 basis-44 flex-col gap-1 text-xs text-muted">
          Filter by word
          <input type="search" value={get('q')} onChange={(e) => setParams({ q: e.target.value })} className={field} />
        </label>
        <Select label="Sort" value={get('sort')} onChange={(v) => setParams({ sort: v })} options={[['', 'Most relevant'], ['date', 'Newest']]} />
        <label className="flex h-8 items-center gap-1.5 text-[13px]">
          <input type="checkbox" checked={get('unread') === '1'} onChange={(e) => setParams({ unread: e.target.checked ? '1' : undefined })} className="size-4 accent-(--accent)" />
          Unread only
        </label>
        <Button onClick={() => setMore(!more)} pressed={more} label={more ? 'Hide filters' : 'Show filters'}>
          <SlidersHorizontal className="size-3.5" /> Filters{advanced > 0 && ` (${advanced})`}
        </Button>
      </div>
      {more && (
        <div className="flex flex-wrap items-end gap-2">
          <Select label="Company" value={get('org')} onChange={(v) => setParams({ org: v })} options={[['', 'All companies'], ...orgs.map((o): [string, string] => [o, o])]} />
          <Select label="Topic" value={get('topic')} onChange={(v) => setParams({ topic: v })} options={[['', 'All topics'], ...topics.map((t): [string, string] => [t, status?.topics?.[t] ?? t])]} />
          <Select label="Priority" value={get('class')} onChange={(v) => setParams({ class: v })} options={[['', 'All'], ...CLASSES.map((c): [string, string] => [c, c])]} />
          <Select label="Relevance" value={get('min')} onChange={(v) => setParams({ min: v })} options={[['', 'Any'], ['5', '5 or more'], ['7', '7 or more'], ['9', '9 or more']]} />
          <label className="flex flex-col gap-1 text-xs text-muted">
            From
            <input type="date" value={get('from')} onChange={(e) => setParams({ from: e.target.value })} className={field} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            To
            <input type="date" value={get('to')} onChange={(e) => setParams({ to: e.target.value })} className={field} />
          </label>
        </div>
      )}
      <div className="flex items-center justify-between gap-2 text-xs text-muted">
        <p role="status">{list.length} {list.length === 1 ? 'result' : 'results'}</p>
        {active && <Button onClick={() => setParams({ q: undefined, org: undefined, topic: undefined, class: undefined, min: undefined, from: undefined, to: undefined, unread: undefined })}>Clear filters</Button>}
      </div>
      {list.length === 0 && <Empty title="Nothing here">{active ? 'No updates match these filters.' : (hint ?? 'Nothing has been collected for this section yet.')}</Empty>}
      {list.slice(0, shown).map((i) => (
        <ItemCard key={i.id} item={i} />
      ))}
      {list.length > shown && (
        <div className="text-center">
          <Button onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, list.length - shown)} more</Button>
        </div>
      )}
    </div>
  )
}

export function useItems() {
  return useData<Item[]>('items.json')
}
