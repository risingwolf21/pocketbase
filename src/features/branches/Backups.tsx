import { Archive, Clock } from 'lucide-react'
import { useBackups } from '@/api/hooks/migrations'
import type { Backup } from '@/api/types'
import { ErrorNotice } from '@/components/ErrorNotice'
import { Freshness } from '@/components/Freshness'
import { Skeleton } from '@/components/ui/skeleton'
import { ToneBadge } from '@/features/logs/LogDetail'
import { regionName } from '@/lib/format'
import type { Tone } from '@/lib/logs'

const STATUS_TONE: Record<Backup['status'], Tone> = {
  COMPLETED: 'ok',
  PENDING: 'warning',
  FAILED: 'error',
  CANCELLED: 'neutral',
  REMOVED: 'neutral',
  ARCHIVED: 'neutral',
}

/** The project's database backups and point-in-time recovery window. Read-only: restoring is done in the dashboard. */
export function Backups({ projectRef }: { projectRef: string }) {
  const backups = useBackups(projectRef)
  const data = backups.data
  const { earliest_physical_backup_date_unix: earliest, latest_physical_backup_date_unix: latest } =
    data?.physical_backup_data ?? {}

  return (
    <div className="grid gap-4">
      <Freshness updatedAt={backups.dataUpdatedAt} isFetching={backups.isFetching} onRefresh={() => void backups.refetch()} />
      <ErrorNotice error={backups.error} />
      {!data ? (
        !backups.error && <Skeleton className="h-48 w-full rounded-2xl" />
      ) : (
        <>
          <div className="grid gap-2 rounded-2xl border bg-card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 font-medium">
                <Clock className="size-4 text-muted-foreground" aria-hidden />
                Point-in-time recovery
              </span>
              <ToneBadge tone={data.pitr_enabled ? 'ok' : 'neutral'}>{data.pitr_enabled ? 'on' : 'off'}</ToneBadge>
            </div>
            {data.pitr_enabled && earliest != null && latest != null ? (
              <p className="text-sm text-muted-foreground">
                Restorable from {new Date(earliest * 1000).toLocaleString()} to {new Date(latest * 1000).toLocaleString()}.
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                {data.pitr_enabled
                  ? 'Recovery points appear once the first backup completes.'
                  : 'Restores use the backups listed below. Point-in-time recovery is an add-on in the Supabase dashboard.'}
              </p>
            )}
            <p className="text-xs text-muted-foreground">Stored in {regionName(data.region)}. Restore from the Supabase dashboard.</p>
          </div>

          {data.backups.length === 0 ? (
            <p className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-4 py-10 text-center text-muted-foreground">
              <Archive className="size-6" aria-hidden />
              No backups listed. Which backups a project gets depends on its plan.
            </p>
          ) : (
            <ul aria-label="Backups" className="divide-y overflow-hidden rounded-2xl border bg-card">
              {data.backups.map((b) => (
                <li key={b.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <span className="text-sm font-medium tabular-nums">{new Date(b.inserted_at).toLocaleString()}</span>
                    <span className="text-xs text-muted-foreground">{b.is_physical_backup ? 'Physical' : 'Logical'} backup</span>
                  </span>
                  <ToneBadge tone={STATUS_TONE[b.status]}>{b.status.toLowerCase()}</ToneBadge>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}
