import { cn } from '@/lib/utils'

/** Three stacked, offset plates: a deck. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-8', className)}>
      <rect width="32" height="32" rx="8" className="fill-primary" />
      <rect x="7" y="8" width="14" height="4" rx="2" className="fill-primary-foreground" opacity="0.55" />
      <rect x="9" y="14" width="16" height="4" rx="2" className="fill-primary-foreground" opacity="0.8" />
      <rect x="11" y="20" width="14" height="4" rx="2" className="fill-primary-foreground" />
    </svg>
  )
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className="text-lg font-bold tracking-tight">Supadeck</span>
    </span>
  )
}
