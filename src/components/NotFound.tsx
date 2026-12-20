import { Link } from '@tanstack/react-router'
import { Compass } from 'lucide-react'

/** Shown for any URL Supadeck has no page for, such as a mistyped project section. */
export function NotFound() {
  return (
    <div className="flex flex-col items-start gap-4 rounded-2xl border border-dashed px-6 py-10">
      <span className="flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground">
        <Compass className="size-6" aria-hidden />
      </span>
      <div className="grid gap-1">
        <h2 className="text-xl font-semibold tracking-tight">Page not found</h2>
        <p className="max-w-prose text-muted-foreground">Supadeck has no page at this address.</p>
      </div>
      <Link to="/" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
        Back to projects
      </Link>
    </div>
  )
}
