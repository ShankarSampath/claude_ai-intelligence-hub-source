import { AlertTriangle, Bookmark, BookmarkCheck, Check, ChevronRight, Copy, ExternalLink, Inbox, Loader2, RefreshCw } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useData } from '../lib/data'
import { toggleSaved, useStore, type SavedRef } from '../lib/store'
import { ago, formatDate } from '../lib/time'
import type { MatrixValue, Status } from '../lib/types'

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ')

/** One shared clock, so "today" stays right when the page is left open overnight. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

export function Time({ iso, dateOnly, time }: { iso: string; dateOnly?: boolean; time?: boolean }) {
  const { utc } = useStore()
  return (
    <time dateTime={iso} className="whitespace-nowrap">
      {formatDate(iso, { utc, dateOnly, time })}
    </time>
  )
}

export function Card({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={cx('min-w-0 rounded-lg border border-line bg-surface p-4', className)}>
      {children}
    </section>
  )
}

const TONES = {
  neutral: 'bg-raised text-muted',
  accent: 'bg-accent-soft text-accent',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-bad-soft text-bad',
}
export function Badge({ children, tone = 'neutral', title }: { children: ReactNode; tone?: keyof typeof TONES; title?: string }) {
  return (
    <span title={title} className={cx('inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap', TONES[tone])}>
      {children}
    </span>
  )
}

const BUTTON =
  'inline-flex min-h-8 items-center justify-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1 text-[13px] font-medium hover:bg-raised'
export function Button({ children, onClick, label, disabled, pressed }: { children: ReactNode; onClick: () => void; label?: string; disabled?: boolean; pressed?: boolean }) {
  return (
    <button type="button" className={cx(BUTTON, pressed && 'border-accent text-accent')} onClick={onClick} aria-label={label} title={label} aria-pressed={pressed} disabled={disabled}>
      {children}
    </button>
  )
}

export function Ext({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cx('text-accent underline-offset-2 hover:underline', className)}>
      {children}
      <ExternalLink aria-label="(opens in a new tab)" className="ml-1 inline size-3 align-[-1px]" />
    </a>
  )
}

export function SaveButton({ id, item }: { id: string; item: Omit<SavedRef, 'at'> }) {
  const saved = Boolean(useStore().saved[id])
  return (
    <Button onClick={() => toggleSaved(id, item)} pressed={saved} label={saved ? `Remove bookmark: ${item.title}` : `Bookmark: ${item.title}`}>
      {saved ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
    </Button>
  )
}

export function Loading({ what }: { what: string }) {
  return (
    <div role="status" className="flex items-center gap-2 rounded-lg border border-line bg-surface p-6 text-muted">
      <Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> Loading {what}
    </div>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-line p-8 text-center">
      <Inbox className="mx-auto mb-2 size-5 text-muted" />
      <p className="font-medium">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-[80ch] text-muted">{children}</div>}
    </div>
  )
}

export function Notice({ tone, children, action }: { tone: 'warn' | 'bad'; children: ReactNode; action?: ReactNode }) {
  return (
    <div role={tone === 'bad' ? 'alert' : undefined} className={cx('flex flex-wrap items-center gap-2 rounded-lg px-3 py-2 text-[13px]', TONES[tone])}>
      <AlertTriangle className="size-4 shrink-0" />
      <div className="min-w-0 flex-1 basis-56">{children}</div>
      {action}
    </div>
  )
}

export function LoadError({ what, error, retry, hasData }: { what: string; error: string; retry: () => void; hasData: boolean }) {
  return (
    <Notice
      tone="bad"
      action={
        <Button onClick={retry}>
          <RefreshCw className="size-3.5" /> Try again
        </Button>
      }
    >
      {error === 'not-collected' ? `There is no ${what} file yet. The first scheduled collection will create it.` : `Could not load ${what}: ${error}.`}
      {hasData && ' Showing the copy loaded earlier.'}
    </Notice>
  )
}

const STALE_HOURS = 30

/** Page title plus an honest line about how old the data is and which sources are failing. */
export function PageHead({ title, intro, section, reviewed }: { title: string; intro: string; section?: string; reviewed?: string }) {
  const { data: status } = useData<Status>('status.json')
  const now = useNow()
  const updated = section ? status?.sections[section] : undefined
  const sources = section && status ? Object.values(status.sources).filter((s) => s.sections.includes(section)) : []
  const failing = sources.filter((s) => s.ok === false)
  const old = updated && now.getTime() - Date.parse(updated) > STALE_HOURS * 3_600_000
  const reviewAge = reviewed ? Math.floor((now.getTime() - Date.parse(reviewed)) / 86_400_000) : 0
  return (
    <header className="mb-5 space-y-2">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="max-w-[80ch] text-muted">{intro}</p>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {section && status && (
          <span>
            Last collected: {updated ? <><Time iso={updated} time /> ({ago(updated, now)})</> : 'not yet'}
          </span>
        )}
        {reviewed && (
          <span>
            Reference notes reviewed: <Time iso={reviewed} />
          </span>
        )}
      </p>
      {old && <Notice tone="warn">This section has not been refreshed for {ago(updated, now).replace(' ago', '')}. Treat it as background, not as today&apos;s news.</Notice>}
      {reviewAge > 60 && <Notice tone="warn">The reference notes here were last reviewed {reviewAge} days ago. Check the linked docs before relying on details.</Notice>}
      {failing.length > 0 && (
        <Notice tone="warn" action={<a className="font-medium underline" href="#/status">See details</a>}>
          {failing.length} of {sources.length} sources for this section failed on the last run. Earlier data from them is kept.
        </Notice>
      )}
    </header>
  )
}

export function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs text-muted">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)} className="h-8 max-w-48 min-w-0 rounded-md border border-line bg-surface px-2 text-[13px] text-ink">
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}

export function Segmented<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [T, string][] }) {
  return (
    <div role="group" aria-label={label} className="flex w-fit max-w-full overflow-x-auto rounded-md border border-line bg-raised p-0.5">
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          aria-pressed={v === value}
          onClick={() => onChange(v)}
          className={cx('min-h-7 rounded px-2.5 text-[13px] font-medium whitespace-nowrap', v === value ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}
        >
          {text}
        </button>
      ))}
    </div>
  )
}

export function Fields({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[10rem_1fr]">
      {rows
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="font-medium text-muted max-sm:-mb-2">{k}</dt>
            <dd className="max-w-[80ch] min-w-0 leading-relaxed">{v}</dd>
          </div>
        ))}
    </dl>
  )
}

export function List({ items, ordered }: { items: string[]; ordered?: boolean }) {
  const Tag = ordered ? 'ol' : 'ul'
  return (
    <Tag className={cx('space-y-1 pl-4', ordered ? 'list-decimal' : 'list-disc', 'marker:text-muted')}>
      {items.map((t) => (
        <li key={t}>{t}</li>
      ))}
    </Tag>
  )
}

export function Flow({ steps, label }: { steps: string[]; label: string }) {
  return (
    <ol aria-label={label} className="flex flex-wrap items-center gap-1.5">
      {steps.map((s, i) => (
        <li key={`${s}${i}`} className="flex items-center gap-1.5">
          <span className="rounded border border-line bg-raised px-2 py-1 text-[13px]">{s}</span>
          {i < steps.length - 1 && <ChevronRight aria-hidden className="size-3.5 text-muted" />}
        </li>
      ))}
    </ol>
  )
}

export function Code({ code, label }: { code: string; label: string }) {
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied('yes')
    } catch {
      setCopied('failed')
    }
    setTimeout(() => setCopied('no'), 2000)
  }
  const multiline = code.includes('\n')
  return (
    <div className="flex items-start gap-2 rounded-md border border-line bg-raised p-2">
      <pre tabIndex={multiline ? 0 : undefined} className="min-w-0 flex-1 overflow-x-auto py-1 pl-1 font-mono text-xs leading-relaxed">
        <code>{code}</code>
      </pre>
      <Button onClick={copy} label={`Copy ${label}`}>
        {copied === 'yes' ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        {copied === 'failed' && 'Select and copy'}
      </Button>
    </div>
  )
}

const MARK: Record<MatrixValue, { text: string; className: string }> = {
  yes: { text: 'Yes', className: 'font-medium text-ink' },
  part: { text: 'Partly', className: 'text-muted' },
  no: { text: 'No', className: 'text-muted opacity-70' },
}

export function MatrixTable({ caption, columns, rows, note }: { caption: string; columns: [string, string][]; rows: { id: string; name: string; sub: string; href: string; matrix: Record<string, MatrixValue> }[]; note: string }) {
  return (
    <figure className="space-y-2">
      <Table caption={caption} head={['Name', ...columns.map(([, label]) => label)]}>
        {rows.map((r) => (
          <tr key={r.id} className="border-t border-line">
            <th scope="row" className="sticky left-0 bg-surface px-3 py-2 text-left font-medium">
              <a href={r.href} className="hover:underline">{r.name}</a>
              <div className="text-xs font-normal text-muted">{r.sub}</div>
            </th>
            {columns.map(([key]) => {
              const mark = MARK[r.matrix[key] ?? 'no']
              return (
                <td key={key} className={cx('px-3 py-2', mark.className)}>
                  {r.matrix[key] === 'yes' && <Check aria-hidden className="mr-1 inline size-3.5 text-good" />}
                  {mark.text}
                </td>
              )
            })}
          </tr>
        ))}
      </Table>
      <figcaption className="text-xs text-muted">{note}</figcaption>
    </figure>
  )
}

export function Table({ caption, head, children }: { caption: string; head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-line bg-surface" tabIndex={0} role="region" aria-label={caption}>
      <table className="w-full border-collapse text-[13px]">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-left text-xs text-muted">
            {head.map((h, i) => (
              <th key={i} scope="col" className={cx('px-3 py-2 font-medium whitespace-nowrap', i === 0 && 'sticky left-0 bg-surface')}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}
