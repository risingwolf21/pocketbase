import { AlertTriangle, HardDrive, OctagonAlert } from 'lucide-react'
import { useDisk, useDiskUtil } from '@/api/hooks/usage'
import { ErrorNotice } from '@/components/ErrorNotice'
import { Skeleton } from '@/components/ui/skeleton'
import { formatBytes, timeAgo } from '@/lib/format'
import { diskUsage, type DiskLevel } from '@/lib/usage'
import { cn } from '@/lib/utils'

const LEVEL: Record<DiskLevel, { fill: string; track: string }> = {
  ok: { fill: 'bg-primary', track: 'bg-primary/15' },
  warning: { fill: 'bg-changing', track: 'bg-changing/20' },
  critical: { fill: 'bg-failed', track: 'bg-failed/15' },
}

/** How full the database disk is, as a meter, plus the provisioned disk. */
export function DiskCard({ projectRef }: { projectRef: string }) {
  const util = useDiskUtil(projectRef)
  const disk = useDisk(projectRef)
  const usage = util.data && diskUsage(util.data.metrics)
  const attrs = disk.data?.attributes

  return (
    <section aria-labelledby="disk-heading" className="grid gap-4 rounded-2xl border bg-card p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 id="disk-heading" className="inline-flex items-center gap-2 text-lg font-semibold tracking-tight">
          <HardDrive className="size-4 text-muted-foreground" aria-hidden />
          Database disk
        </h2>
        {util.data && <span className="text-xs text-muted-foreground">Measured {timeAgo(Date.parse(util.data.timestamp))}</span>}
      </div>
      <ErrorNotice error={util.error} />
      {usage ? (
        <div className="grid gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p>
              <span className="text-2xl font-semibold">{formatBytes(usage.used)}</span>{' '}
              <span className="text-muted-foreground">of {formatBytes(usage.size)} used</span>
            </p>
            <span className="text-sm font-medium tabular-nums">{Math.round(usage.ratio * 100)}%</span>
          </div>
          <div
            role="meter"
            aria-label="Disk used"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(usage.ratio * 100)}
            aria-valuetext={`${Math.round(usage.ratio * 100)}%, ${formatBytes(usage.used)} of ${formatBytes(usage.size)}`}
            className={cn('h-2 overflow-hidden rounded-full', LEVEL[usage.level].track)}
          >
            <div className={cn('h-full rounded-full', LEVEL[usage.level].fill)} style={{ width: `${Math.min(100, usage.ratio * 100)}%` }} />
          </div>
          <p className="text-sm text-muted-foreground">{formatBytes(usage.free)} free</p>
          {usage.level !== 'ok' && (
            <p className={cn('flex items-center gap-2 text-sm font-medium', usage.level === 'critical' ? 'text-failed' : 'text-changing')}>
              {usage.level === 'critical' ? <OctagonAlert className="size-4" aria-hidden /> : <AlertTriangle className="size-4" aria-hidden />}
              {usage.level === 'critical'
                ? 'Almost full. A full disk can stop the database from accepting writes.'
                : 'Filling up. Check the disk settings in the Supabase dashboard.'}
            </p>
          )}
        </div>
      ) : (
        !util.error && <Skeleton className="h-16 w-full rounded-xl" />
      )}
      {attrs && (
        <p className="border-t pt-3 text-xs text-muted-foreground tabular-nums">
          Provisioned: {attrs.size_gb} GB {attrs.type} · {attrs.iops.toLocaleString()} IOPS
          {'throughput_mibps' in attrs && attrs.throughput_mibps ? ` · ${attrs.throughput_mibps} MiB/s` : ''}
        </p>
      )}
      <ErrorNotice error={disk.error} />
    </section>
  )
}
