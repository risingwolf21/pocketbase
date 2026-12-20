import type { ProjectStatus } from '@/api/types'
import { projectStatus, type StatusTone } from '@/features/projects/status'
import { cn } from '@/lib/utils'

const dotTone: Record<StatusTone, string> = {
  live: 'bg-live',
  changing: 'bg-changing status-breathe',
  stopped: 'bg-stopped',
  failed: 'bg-failed',
}

const textTone: Record<StatusTone, string> = {
  live: 'text-live',
  changing: 'text-changing',
  stopped: 'text-muted-foreground',
  failed: 'text-failed',
}

export function StatusDot({ tone, className }: { tone: StatusTone; className?: string }) {
  return <span aria-hidden className={cn('inline-block size-2.5 shrink-0 rounded-full', dotTone[tone], className)} />
}

export function StatusBadge({ status, className }: { status: ProjectStatus; className?: string }) {
  const { label, tone } = projectStatus(status)
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm font-medium', textTone[tone], className)}>
      <StatusDot tone={tone} />
      {label}
    </span>
  )
}
