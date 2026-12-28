import { ArrowLeft } from 'lucide-react'
import { Empty } from '../components/ui'

export function Back({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
      <ArrowLeft className="size-3.5" /> {label}
    </a>
  )
}

export function NotFound({ what, back }: { what: string; back: string }) {
  return (
    <Empty title={`This ${what} does not exist`}>
      <a href={back} className="text-accent hover:underline">Go back to the list</a>
    </Empty>
  )
}
