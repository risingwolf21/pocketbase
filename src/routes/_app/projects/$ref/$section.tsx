import { createFileRoute, notFound } from '@tanstack/react-router'
import { findSection } from '@/app/nav'

/**
 * Placeholder for sections that have no route file yet. A slice that builds a section adds
 * `src/routes/_app/projects/$ref/<slug>.tsx`, which takes precedence over this route.
 */
export const Route = createFileRoute('/_app/projects/$ref/$section')({
  beforeLoad: ({ params }) => {
    if (!findSection(params.section)) throw notFound()
  },
  component: ComingSoon,
})

function ComingSoon() {
  const { section } = Route.useParams()
  const info = findSection(section)!
  const Icon = info.icon
  return (
    <div className="flex flex-col items-start gap-4 rounded-2xl border border-dashed px-6 py-10">
      <span className="flex size-12 items-center justify-center rounded-xl bg-accent text-accent-foreground">
        <Icon className="size-6" aria-hidden />
      </span>
      <div className="grid gap-1">
        <h2 className="text-xl font-semibold tracking-tight">{info.label} is coming soon</h2>
        <p className="max-w-prose text-muted-foreground">
          This part of Supadeck is not built yet. Until then, use the Supabase dashboard for {info.label.toLowerCase()}.
        </p>
      </div>
    </div>
  )
}
