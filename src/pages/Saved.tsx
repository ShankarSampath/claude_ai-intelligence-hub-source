import { useRef, useState } from 'react'
import { Button, Card, Empty, Ext, Notice, PageHead, SaveButton, Time } from '../components/ui'
import { getState, replaceState, sanitise, useStore } from '../lib/store'
import { dayKey } from '../lib/time'

export default function Saved() {
  const store = useStore()
  const file = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const saved = Object.entries(store.saved).sort(([, a], [, b]) => b.at.localeCompare(a.at))
  const notes = Object.entries(store.routine).filter(([, d]) => d.notes.trim()).sort(([a], [b]) => b.localeCompare(a))
  const download = () => {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([JSON.stringify(getState(), null, 2)], { type: 'application/json' }))
    link.download = `ai-hub-progress-${dayKey(new Date())}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  const restore = async (f: File | undefined) => {
    if (!f) return
    try {
      const raw: unknown = JSON.parse(await f.text())
      if (typeof raw !== 'object' || raw === null || !('saved' in raw)) throw new Error('wrong shape')
      replaceState(sanitise(raw))
      setMessage({ ok: true, text: 'Your progress has been restored.' })
    } catch {
      setMessage({ ok: false, text: 'This file is not a progress export from this site. Nothing was changed.' })
    }
    if (file.current) file.current.value = ''
  }
  return (
    <>
      <PageHead title="Saved" intro="Your bookmarks and notes. They are stored only in this browser." />
      <div className="space-y-6">
        <section className="space-y-2">
          <h2 className="text-base font-semibold">Bookmarks</h2>
          {saved.length === 0 && <Empty title="No bookmarks yet">Use the bookmark button on any update, agent, tool, repository or project.</Empty>}
          {saved.map(([id, s]) => (
            <Card key={id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                {s.url.startsWith('#') ? <a href={s.url} className="font-medium text-accent hover:underline">{s.title}</a> : <Ext href={s.url} className="font-medium">{s.title}</Ext>}
                <p className="text-xs text-muted">{s.type}{s.at && <>, saved <Time iso={s.at} /></>}</p>
              </div>
              <SaveButton id={id} item={s} />
            </Card>
          ))}
        </section>
        {notes.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-base font-semibold">Learning notes</h2>
            {notes.map(([day, d]) => <Card key={day}><p className="text-xs text-muted"><Time iso={day} /></p><p className="mt-1 max-w-[80ch] whitespace-pre-wrap">{d.notes}</p></Card>)}
          </section>
        )}
        <Card className="space-y-3">
          <h2 className="font-semibold">Back up your progress</h2>
          <p className="max-w-[80ch] text-muted">Clearing your browser data deletes bookmarks, notes and progress. Export a file to keep them or to move to another device. Importing replaces what is here.</p>
          <div className="flex gap-2">
            <Button onClick={download}>Export</Button>
            <Button onClick={() => file.current?.click()}>Import</Button>
            <input ref={file} type="file" accept="application/json,.json" aria-label="Progress file" className="hidden" onChange={(e) => void restore(e.target.files?.[0])} />
          </div>
          {message && (message.ok ? <p role="status">{message.text}</p> : <Notice tone="bad">{message.text}</Notice>)}
        </Card>
      </div>
    </>
  )
}
