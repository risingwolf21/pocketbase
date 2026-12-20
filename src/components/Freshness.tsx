import { useEffect, useState } from 'react'
import { RefreshCw, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { timeAgo } from '@/lib/format'
import { useOnline } from '@/lib/online'
import { cn } from '@/lib/utils'

/** "Updated 3 minutes ago", or the offline equivalent, plus a refresh button. */
export function Freshness({
  updatedAt,
  isFetching,
  onRefresh,
  className,
}: {
  updatedAt: number
  isFetching: boolean
  onRefresh: () => void
  className?: string
}) {
  const online = useOnline()
  const [, tick] = useState(0)
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 30_000)
    return () => clearInterval(id)
  }, [])

  const when = updatedAt > 0 ? timeAgo(updatedAt) : null

  return (
    <div className={cn('flex items-center gap-2 text-sm text-muted-foreground', className)} aria-live="polite">
      {online ? (
        <span>{isFetching ? 'Refreshing…' : when ? `Updated ${when}` : 'Not loaded yet'}</span>
      ) : (
        <span className="inline-flex items-center gap-1.5 font-medium text-changing">
          <WifiOff className="size-3.5" aria-hidden />
          {when ? `Offline, showing data from ${when}` : 'Offline, nothing saved yet'}
        </span>
      )}
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={onRefresh}
        disabled={!online || isFetching}
        aria-label="Refresh"
        className="-my-1"
      >
        <RefreshCw className={cn(isFetching && 'animate-spin')} aria-hidden />
      </Button>
    </div>
  )
}
