import { cn } from '@/lib/utils'

/** An on/off switch with its label, sized for a thumb. */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
  className,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
  disabled?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn('group inline-flex min-h-10 items-center gap-3 text-left text-sm font-medium disabled:opacity-50', className)}
    >
      <span className="relative h-7 w-12 shrink-0 rounded-full bg-muted transition-colors group-aria-checked:bg-primary">
        <span className="absolute top-1 left-1 size-5 rounded-full bg-background shadow-sm transition-transform group-aria-checked:translate-x-5" />
      </span>
      {label}
    </button>
  )
}
