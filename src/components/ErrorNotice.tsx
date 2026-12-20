import { Link } from '@tanstack/react-router'
import { AlertTriangle, Clock, WifiOff } from 'lucide-react'
import { ApiError } from '@/api/client'
import { cn } from '@/lib/utils'

/** Explains a failed request in plain words, with a way forward where there is one. */
export function ErrorNotice({ error, className }: { error: unknown; className?: string }) {
  if (!error) return null
  const apiError = error instanceof ApiError ? error : undefined
  const Icon = apiError?.kind === 'rate_limited' ? Clock : apiError?.kind === 'offline' ? WifiOff : AlertTriangle
  const message = error instanceof Error ? error.message : 'Something went wrong.'

  return (
    <div
      role="alert"
      className={cn(
        'flex gap-3 rounded-xl border px-4 py-3 text-sm',
        apiError?.kind === 'rate_limited' || apiError?.kind === 'offline'
          ? 'border-changing/40 bg-changing/10'
          : 'border-destructive/30 bg-destructive/10 text-destructive',
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p>
        {message}
        {apiError?.kind === 'network' && (
          <>
            {' '}
            <Link to="/settings" className="font-medium underline underline-offset-4">
              Open settings
            </Link>
          </>
        )}
      </p>
    </div>
  )
}
