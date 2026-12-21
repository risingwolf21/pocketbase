import { useState, type ReactNode } from 'react'
import { FileCode2, Package, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { useDeleteFunction, useFunctionBody, useSetVerifyJwt } from '@/api/hooks/functions'
import { useLogs, type LogEntry } from '@/api/hooks/logs'
import { projectUrl } from '@/api/dataPlane'
import type { EdgeFunction } from '@/api/types'
import { CopyButton } from '@/components/CopyButton'
import { ErrorNotice } from '@/components/ErrorNotice'
import { Freshness } from '@/components/Freshness'
import { OfflineNote } from '@/components/OfflineNote'
import { SegmentTabs } from '@/components/SegmentTabs'
import { Switch } from '@/components/Switch'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { LogDetail, ToneBadge } from '@/features/logs/LogDetail'
import { ConfirmByName } from '@/features/projects/ConfirmByName'
import { formatLogTime, timeAgo } from '@/lib/format'
import { useOnline } from '@/lib/online'
import { cn } from '@/lib/utils'
import { FunctionStatus } from './FunctionList'

type View = 'source' | 'logs'

/** One function: its details, JWT setting, deployed source, recent logs, and delete. */
export function FunctionDetail({
  projectRef,
  fn,
  onDeleted,
  onRedeploy,
}: {
  projectRef: string
  fn: EdgeFunction
  onDeleted: () => void
  onRedeploy: () => void
}) {
  const online = useOnline()
  const [view, setView] = useState<View>('source')
  const [confirming, setConfirming] = useState(false)
  const verify = useSetVerifyJwt(projectRef, fn.slug)
  const remove = useDeleteFunction(projectRef)
  const url = `${projectUrl(projectRef)}/functions/v1/${fn.slug}`

  const rows: [string, ReactNode][] = [
    ['Status', <FunctionStatus key="s" status={fn.status} />],
    ['Version', fn.version],
    ['Updated', timeAgo(fn.updated_at)],
    ['Created', new Date(fn.created_at).toLocaleString()],
    ...(fn.entrypoint_path ? [['Entrypoint', <span key="e" className="font-mono text-xs">{shortPath(fn.entrypoint_path)}</span>] as [string, ReactNode]] : []),
  ]

  return (
    <div className="grid gap-6">
      <div className="grid gap-3 rounded-2xl border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 font-mono text-sm break-all text-muted-foreground">{url}</span>
          <CopyButton text={url} label="Copy URL" />
        </div>
        <dl className="divide-y">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="min-w-0 text-right text-sm font-medium break-all">{value}</dd>
            </div>
          ))}
        </dl>
        <Switch
          label="Verify JWT"
          checked={verify.isPending ? !!verify.variables : (fn.verify_jwt ?? false)}
          disabled={!online || verify.isPending}
          onChange={(next) =>
            verify.mutate(next, {
              onSuccess: () => toast.success(next ? 'JWT verification on' : 'JWT verification off'),
              onError: (e) => toast.error(e.message),
            })
          }
        />
        <p className="-mt-2 text-xs text-muted-foreground">
          When on, callers must send a valid JWT (the anon key or a user token) in the Authorization header.
        </p>
      </div>

      <div className="grid gap-4">
        <SegmentTabs
          label="Function"
          value={view}
          onChange={setView}
          tabs={[
            { id: 'source', label: 'Source' },
            { id: 'logs', label: 'Logs' },
          ]}
        />
        <div role="tabpanel">
          {view === 'source' ? <FunctionSource projectRef={projectRef} slug={fn.slug} /> : <FunctionLogs projectRef={projectRef} fn={fn} />}
        </div>
      </div>

      <div className="grid gap-3">
        <OfflineNote />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="h-11 sm:h-9" disabled={!online} onClick={onRedeploy}>
            <Upload aria-hidden />
            Deploy new version
          </Button>
          <Button variant="outline" className="h-11 text-destructive sm:h-9" disabled={!online} onClick={() => setConfirming(true)}>
            <Trash2 aria-hidden />
            Delete function
          </Button>
        </div>
      </div>

      <ConfirmByName
        open={confirming}
        onOpenChange={setConfirming}
        name={fn.slug}
        title={`Delete ${fn.slug}?`}
        description="The function stops answering requests at once. Its source is not kept."
        actionLabel="Delete"
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(fn.slug, {
            onSuccess: () => {
              toast.success(`Deleted ${fn.slug}`)
              setConfirming(false)
              onDeleted()
            },
            onError: (e) => toast.error(e.message),
          })
        }
      />
    </div>
  )
}

/** Entrypoints come back as file:// URLs from the build machine; the last two segments say enough. */
function shortPath(path: string) {
  return path.replace(/^file:\/\//, '').split('/').slice(-2).join('/')
}

function FunctionSource({ projectRef, slug }: { projectRef: string; slug: string }) {
  const body = useFunctionBody(projectRef, slug)
  const [picked, setPicked] = useState<string | null>(null)

  if (body.error) return <ErrorNotice error={body.error} />
  if (!body.data) return <Skeleton className="h-64 w-full rounded-2xl" />
  if (body.data.kind === 'bundle' || body.data.files.length === 0) {
    return (
      <p className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
        <Package className="size-6" aria-hidden />
        This version was deployed as a compiled bundle, so its source cannot be shown here. To get it, run{' '}
        <code className="font-mono text-foreground">supabase functions download {slug}</code>
      </p>
    )
  }

  const { files, entrypoint } = body.data
  const current = files.find((f) => f.name === picked) ?? files.find((f) => f.name === entrypoint) ?? files[0]
  return (
    <div className="grid gap-3">
      {files.length > 1 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0">
          {files.map((file) => (
            <button
              key={file.name}
              type="button"
              aria-pressed={file === current}
              onClick={() => setPicked(file.name)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-xs text-muted-foreground aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              <FileCode2 className="size-3.5" aria-hidden />
              {file.name}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate font-mono text-sm">{current.name}</span>
        <CopyButton text={current.text} label="Copy" />
      </div>
      <pre className="max-h-[60dvh] overflow-auto rounded-2xl border bg-muted/50 p-4 font-mono text-xs leading-relaxed">
        {current.text}
      </pre>
    </div>
  )
}

const LOG_KINDS = [
  { id: 'function_logs', label: 'Console' },
  { id: 'function_edge_logs', label: 'Requests' },
] as const

type LogKind = (typeof LOG_KINDS)[number]['id']

/** The last hour of this function's console output or requests. */
function FunctionLogs({ projectRef, fn }: { projectRef: string; fn: EdgeFunction }) {
  const [source, setSource] = useState<LogKind>('function_logs')
  const [open, setOpen] = useState<LogEntry | null>(null)
  const logs = useLogs(projectRef, { filter: { source, functionId: fn.id }, range: { preset: '1h' } })

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          {LOG_KINDS.map((kind) => (
            <button
              key={kind.id}
              type="button"
              aria-pressed={source === kind.id}
              onClick={() => setSource(kind.id)}
              className="rounded-full border px-3 py-1.5 text-sm font-medium text-muted-foreground aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {kind.label}
            </button>
          ))}
        </div>
        <Freshness updatedAt={logs.dataUpdatedAt} isFetching={logs.isFetching} onRefresh={() => void logs.refetch()} />
      </div>
      <ErrorNotice error={logs.error} />
      {!logs.data ? (
        !logs.error && <Skeleton className="h-40 w-full rounded-2xl" />
      ) : logs.data.length === 0 ? (
        <p className="rounded-2xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
          Nothing logged in the last hour.
        </p>
      ) : (
        <ul aria-label="Function log entries" className={cn('divide-y overflow-hidden rounded-2xl border bg-card', logs.isPlaceholderData && 'opacity-60')}>
          {logs.data.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                onClick={() => setOpen(entry)}
                className="grid w-full gap-1 px-4 py-3 text-left transition-colors hover:bg-muted/60"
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
      )}
      <LogDetail entry={open} source={source} onOpenChange={(o) => !o && setOpen(null)} />
    </div>
  )
}
