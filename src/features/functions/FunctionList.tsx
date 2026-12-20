import { ChevronRight, ShieldCheck, Zap } from 'lucide-react'
import type { EdgeFunction } from '@/api/types'
import { ToneBadge } from '@/features/logs/LogDetail'
import { timeAgo } from '@/lib/format'
import type { Tone } from '@/lib/logs'

const STATUS_TONE: Record<EdgeFunction['status'], Tone> = { ACTIVE: 'ok', THROTTLED: 'warning', REMOVED: 'neutral' }

export function FunctionStatus({ status }: { status: EdgeFunction['status'] }) {
  return <ToneBadge tone={STATUS_TONE[status]}>{status.toLowerCase()}</ToneBadge>
}

export function FunctionList({ functions, onOpen }: { functions: EdgeFunction[]; onOpen: (slug: string) => void }) {
  if (functions.length === 0) {
    return (
      <p className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-4 py-10 text-center text-muted-foreground">
        <Zap className="size-6" aria-hidden />
        No edge functions yet. Deploy one from a single file.
      </p>
    )
  }
  return (
    <ul aria-label="Edge functions" className="divide-y overflow-hidden rounded-2xl border bg-card">
      {functions.map((fn) => (
        <li key={fn.id}>
          <button
            type="button"
            onClick={() => onOpen(fn.slug)}
            className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/60 sm:px-5"
          >
            <span className="grid min-w-0 flex-1 gap-1">
              <span className="flex items-center gap-2">
                <span className="truncate font-mono text-[15px] font-medium">{fn.slug}</span>
                <FunctionStatus status={fn.status} />
              </span>
              <span className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground tabular-nums">
                <span>v{fn.version}</span>
                <span>Updated {timeAgo(fn.updated_at)}</span>
                {fn.verify_jwt && (
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="size-3" aria-hidden />
                    JWT
                  </span>
                )}
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  )
}
