import type { ReactNode } from 'react'
import type { LogEntry } from '@/api/hooks/logs'
import { CopyButton } from '@/components/CopyButton'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { formatLogTime } from '@/lib/format'
import { LOG_SOURCES, type LogSourceId, type Tone } from '@/lib/logs'
import { cn } from '@/lib/utils'

const toneClass: Record<Tone, string> = {
  error: 'border-failed/30 bg-failed/10 text-failed',
  warning: 'border-changing/40 bg-changing/10 text-changing',
  ok: 'border-live/30 bg-live/10 text-live',
  neutral: 'border-border bg-muted text-muted-foreground',
}

/** A status code or severity, coloured by how alarming it is. */
export function ToneBadge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={cn('inline-flex shrink-0 rounded-md border px-1.5 py-px font-mono text-[11px] font-medium', toneClass[tone])}>
      {children}
    </span>
  )
}

/** The full entry in a bottom sheet: whole message and the row's JSON as the API sent it. */
export function LogDetail({
  entry,
  source,
  onOpenChange,
}: {
  entry: LogEntry | null
  source: LogSourceId
  onOpenChange: (open: boolean) => void
}) {
  const json = entry ? JSON.stringify(entry.row, null, 2) : ''
  return (
    <Sheet open={entry !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[85dvh] w-full max-w-2xl gap-0 rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2 text-xl tracking-tight">
            {entry?.badge && <ToneBadge tone={entry.tone}>{entry.badge}</ToneBadge>}
            Log entry
          </SheetTitle>
          <SheetDescription className="tabular-nums">
            {LOG_SOURCES.find((s) => s.id === source)?.label}
            {entry?.time != null && ` · ${formatLogTime(entry.time)}`}
          </SheetDescription>
        </SheetHeader>
        {entry && (
          <div className="grid min-h-0 gap-4 overflow-y-auto px-4 pb-4">
            <p className="font-mono text-[13px] break-all whitespace-pre-wrap">{entry.message || '(no message)'}</p>
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Metadata</h3>
                <CopyButton text={json} label="Copy JSON" />
              </div>
              <pre className="overflow-x-auto rounded-xl border bg-muted/50 p-3 font-mono text-xs leading-relaxed">{json}</pre>
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
