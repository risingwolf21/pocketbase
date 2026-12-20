import { cn } from '@/lib/utils'

/** A row of two or three tabs in a pill, as on the Advisors page. The caller keeps the choice in the URL. */
export function SegmentTabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
  className,
}: {
  label: string
  tabs: { id: T; label: string }[]
  value: T
  onChange: (id: T) => void
  className?: string
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn('grid gap-1 rounded-xl bg-muted p-1', className)}
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          type="button"
          aria-selected={value === tab.id}
          onClick={() => onChange(tab.id)}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-lg text-sm font-medium text-muted-foreground transition-colors aria-selected:bg-background aria-selected:text-foreground aria-selected:shadow-sm"
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}
