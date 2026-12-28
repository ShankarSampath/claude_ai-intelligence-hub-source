import { ChevronDown, Circle, CircleCheck, FlaskConical, Newspaper, Rocket, Sparkles, Star, Wrench } from 'lucide-react'
import { useState } from 'react'
import { useData } from '../lib/data'
import { markRead, toggleRead, useStore } from '../lib/store'
import { FRESH_LABEL, freshness } from '../lib/time'
import type { Item, Role, Status } from '../lib/types'
import { Badge, Button, cx, Ext, Fields, SaveButton, Time, useNow } from './ui'

const CLASS_ICON: Record<string, typeof Star> = {
  'Critical breakthrough': Star,
  'Major release': Rocket,
  'Important update': Sparkles,
  'Interesting research': FlaskConical,
  'Experimental project': Wrench,
  'General industry news': Newspaper,
}

export const CONFIDENCE: Record<Item['confidence'], { label: string; help: string }> = {
  confirmed: { label: 'Confirmed', help: 'Published by the organisation, authors or project itself.' },
  detected: { label: 'Detected', help: 'Found automatically in a registry. The provider may not have announced it.' },
  reported: { label: 'Reported', help: 'Reported by the press or a newsletter. Check the original before relying on it.' },
  discussion: { label: 'Community', help: 'Community opinion or discussion, not a confirmed fact.' },
}

const ROLE: Record<Role, string> = { agent: 'Agent', eval: 'Evaluation', voice: 'Voice' }

function Relevance({ item }: { item: Item }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs" aria-label="Relevance out of 10">
      {(Object.keys(ROLE) as Role[]).map((r) => (
        <li key={r} title={item.relevance[r].why} className={cx('tabular-nums', item.relevance[r].score >= 7 ? 'font-medium text-ink' : 'text-muted')}>
          {ROLE[r]} {item.relevance[r].score}/10
        </li>
      ))}
    </ul>
  )
}

const LABELS = {
  news: { what: 'What happened', why: 'Why it matters', technical: 'How it works', changed: 'What changed', implications: 'What you can do' },
  paper: { what: 'Contribution', why: 'Problem', technical: 'Method', changed: 'Results', implications: 'Practical use' },
}

export function ItemCard({ item, open: startOpen = false }: { item: Item; open?: boolean }) {
  const [open, setOpen] = useState(startOpen)
  const store = useStore()
  const { data: status } = useData<Status>('status.json')
  const fresh = freshness(item.published, item.date_only, useNow())
  const read = Boolean(store.read[item.id])
  const Icon = CLASS_ICON[item.class] ?? Newspaper
  const labels = LABELS[item.kind === 'paper' ? 'paper' : 'news']
  const analysed = item.analysis_by !== 'rules'
  const topics = item.topics.map((t) => status?.topics?.[t] ?? t)
  return (
    <article className="rounded-lg border border-line bg-surface p-4" data-testid="item">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <Badge tone={item.class === 'Major release' || item.class === 'Critical breakthrough' ? 'accent' : 'neutral'}>
          <Icon className="size-3" /> {item.class}
        </Badge>
        <span className="font-medium text-ink">{item.org}</span>
        <Time iso={item.published} dateOnly={item.date_only} time />
        <Badge tone={fresh === 'background' ? 'warn' : 'neutral'}>{FRESH_LABEL[fresh]}</Badge>
        {item.confidence !== 'confirmed' && (
          <Badge tone="warn" title={CONFIDENCE[item.confidence].help}>{CONFIDENCE[item.confidence].label}</Badge>
        )}
      </div>
      <h3 className={cx('mt-2 text-[15px] leading-snug font-semibold', read && 'text-muted')}>
        <a href={item.url} target="_blank" rel="noopener noreferrer" className="hover:underline" onClick={() => markRead(item.id)}>
          {item.headline}
        </a>
      </h3>
      {item.authors && item.authors.length > 0 && (
        <p className="mt-1 text-xs text-muted">{item.authors.slice(0, 4).join(', ')}{item.authors.length > 4 && ` and ${item.authors.length - 4} more`}</p>
      )}
      <p className={cx('mt-1.5 max-w-[80ch] leading-relaxed', !open && 'line-clamp-3')}>{item.what || 'The source gave no summary.'}</p>
      {!open && item.why && <p className="mt-1.5 line-clamp-2 max-w-[80ch] text-muted">{labels.why}: {item.why}</p>}
      {open && (
        <div className="mt-4 space-y-4 border-t border-line pt-4">
          {analysed ? (
            <Fields
              rows={[
                [labels.why, item.why],
                [labels.technical, item.technical],
                [labels.changed, item.changed],
                [labels.implications, item.implications],
                ['Limitations', item.limitations],
              ]}
            />
          ) : (
            <p className="max-w-[80ch] text-muted">
              This entry was collected automatically and nobody has written an analysis yet. The text above is the publisher&apos;s own summary. Read the source for technical details.
            </p>
          )}
          <Fields
            rows={[
              ['Source', <Ext href={item.url}>{item.source}</Ext>],
              ['Code', item.code ? <Ext href={item.code}>{item.code.replace('https://github.com/', '')}</Ext> : null],
              ['Also covered by', item.also.length > 0 ? item.also.map((a) => <span key={a.url} className="mr-3"><Ext href={a.url}>{a.name}</Ext></span>) : null],
              ['Priority', `${item.class}. ${item.class_reason}`],
              ...(Object.keys(ROLE) as Role[]).map((r): [string, string] => [`${ROLE[r]} ${item.relevance[r].score}/10`, item.relevance[r].why]),
              ['Topics', topics.join(', ')],
              ['Confidence', `${CONFIDENCE[item.confidence].label}. ${CONFIDENCE[item.confidence].help}`],
              ['Written by', item.analysis_by === 'editorial' ? `Edited summary. ${item.basis ?? 'Based on the linked source.'}` : analysed ? `AI analysis (${item.analysis_by.replace('llm:', '')}) from the source text.` : 'Automatic rules'],
            ]}
          />
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <Relevance item={item} />
        <div className="flex gap-1.5">
          <Button onClick={() => { setOpen(!open); if (!open) markRead(item.id) }} label={`${open ? 'Hide' : 'Show'} details: ${item.headline}`}>
            {open ? 'Less' : 'Details'} <ChevronDown className={cx('size-3.5', open && 'rotate-180')} />
          </Button>
          <Button onClick={() => toggleRead(item.id)} pressed={read} label={read ? 'Mark as unread' : 'Mark as read'}>
            {read ? <CircleCheck className="size-4" /> : <Circle className="size-4" />}
          </Button>
          <SaveButton id={`item:${item.id}`} item={{ title: item.headline, url: item.url, type: item.kind === 'paper' ? 'Paper' : 'Update' }} />
        </div>
      </div>
    </article>
  )
}
