import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Radio } from 'lucide-react'
import { LIVE_INTERVAL_MS, useLogs, type LogEntry } from '@/api/hooks/logs'
import { ErrorNotice } from '@/components/ErrorNotice'
import { Freshness } from '@/components/Freshness'
import { Skeleton } from '@/components/ui/skeleton'
import { LogDetail, ToneBadge } from '@/features/logs/LogDetail'
import { LogFilters, logsView, parseLogsSearch, type LogsSearch } from '@/features/logs/LogFilters'
import { formatLogTime } from '@/lib/format'
import { LOG_LIMIT } from '@/lib/logs'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_app/projects/$ref/logs')({
  validateSearch: parseLogsSearch,
  component: LogsPage,
})

function LogsPage() {
  const { ref } = Route.useParams()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const [live, setLive] = useState(false)
  const [open, setOpen] = useState<LogEntry | null>(null)

  const { source, level, range, canGoLive } = logsView(search)
  const logs = useLogs(ref, {
    filter: { source, search: search.q, level },
    range,
    live: live && canGoLive,
  })

  const update = (next: Partial<LogsSearch>) =>
    void navigate({ search: (prev) => ({ ...prev, ...next }), replace: true })

  return (
    <div className="grid gap-4">
      <LogFilters search={search} onChange={update} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Freshness updatedAt={logs.dataUpdatedAt} isFetching={logs.isFetching} onRefresh={() => void logs.refetch()} />
        <button
          type="button"
          role="switch"
          aria-checked={live && canGoLive}
          disabled={!canGoLive}
          onClick={() => setLive((v) => !v)}
          title={
            canGoLive
              ? `Refreshes every ${LIVE_INTERVAL_MS / 1000} seconds while this page is open`
              : 'Live needs a time range that ends now'
          }
          className="group inline-flex h-10 items-center gap-2.5 rounded-full border bg-card pr-4 pl-1.5 text-sm font-medium disabled:opacity-50"
        >
          <span className="relative h-7 w-12 rounded-full bg-muted transition-colors group-aria-checked:bg-primary">
            <span className="absolute top-1 left-1 flex size-5 items-center justify-center rounded-full bg-background shadow-sm transition-transform group-aria-checked:translate-x-5">
              <Radio className="size-3 text-muted-foreground group-aria-checked:text-primary" aria-hidden />
            </span>
          </span>
          Live
        </button>
      </div>

      <ErrorNotice error={logs.error} />

      {!logs.data ? (
        !logs.error && <Skeleton className="h-64 w-full rounded-2xl" />
      ) : logs.data.length === 0 ? (
        <p className="rounded-2xl border border-dashed px-4 py-8 text-center text-muted-foreground">
          No log entries in this time range.
        </p>
      ) : (
        <>
          <ul
            aria-label="Log entries"
            className={cn('divide-y overflow-hidden rounded-2xl border bg-card', logs.isPlaceholderData && 'opacity-60')}
          >
            {logs.data.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  onClick={() => setOpen(entry)}
                  className="grid w-full gap-1 px-4 py-3 text-left transition-colors hover:bg-muted/60 sm:px-5"
                >
                  <span className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
                    {entry.badge && <ToneBadge tone={entry.tone}>{entry.badge}</ToneBadge>}
                    {entry.time !== null ? formatLogTime(entry.time) : 'Unknown time'}
                  </span>
                  <span className="line-clamp-2 font-mono text-[13px] break-all">{entry.message || '(no message)'}</span>
                </button>
              </li>
            ))}
          </ul>
          {logs.data.length >= LOG_LIMIT && (
            <p className="text-xs text-muted-foreground">
              Showing the newest {LOG_LIMIT} entries. Narrow the time range or search to find older ones.
            </p>
          )}
        </>
      )}

      <LogDetail entry={open} source={source} onOpenChange={(o) => !o && setOpen(null)} />
    </div>
  )
}
