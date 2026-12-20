import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { CircleCheck, ExternalLink } from 'lucide-react'
import { useAdvisors, type AdvisorKind } from '@/api/hooks/advisors'
import type { Lint, LintLevel } from '@/api/types'
import { CopyButton } from '@/components/CopyButton'
import { ErrorNotice } from '@/components/ErrorNotice'
import { Freshness } from '@/components/Freshness'
import { Skeleton } from '@/components/ui/skeleton'
import { affectedObject, countByLevel, fixSql, groupByLevel } from '@/lib/advisors'
import { cn } from '@/lib/utils'

const KINDS: { id: AdvisorKind; label: string }[] = [
  { id: 'security', label: 'Security' },
  { id: 'performance', label: 'Performance' },
]

export const Route = createFileRoute('/_app/projects/$ref/advisors')({
  validateSearch: (search: Record<string, unknown>): { kind?: AdvisorKind } => ({
    kind: search.kind === 'performance' ? 'performance' : undefined,
  }),
  component: AdvisorsPage,
})

const LEVELS: Record<LintLevel, { heading: string; badge: string; dot: string }> = {
  ERROR: { heading: 'Errors', badge: 'border-failed/30 bg-failed/10 text-failed', dot: 'bg-failed' },
  WARN: { heading: 'Warnings', badge: 'border-changing/40 bg-changing/10 text-changing', dot: 'bg-changing' },
  INFO: { heading: 'Suggestions', badge: 'border-border bg-muted text-muted-foreground', dot: 'bg-stopped' },
}

function AdvisorsPage() {
  const { ref } = Route.useParams()
  const { kind = 'security' } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const security = useAdvisors(ref, 'security')
  const performance = useAdvisors(ref, 'performance')
  const lints = kind === 'security' ? security : performance

  return (
    <div className="grid gap-4">
      <div role="tablist" aria-label="Advisors" className="grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
        {KINDS.map(({ id, label }) => {
          const data = (id === 'security' ? security : performance).data
          const counts = data && countByLevel(data)
          return (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={kind === id}
              onClick={() => void navigate({ search: { kind: id === 'security' ? undefined : id }, replace: true })}
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg text-sm font-medium text-muted-foreground transition-colors aria-selected:bg-background aria-selected:text-foreground aria-selected:shadow-sm"
            >
              {label}
              {counts && counts.ERROR + counts.WARN > 0 && (
                <span
                  className={cn(
                    'min-w-5 rounded-full px-1.5 text-xs tabular-nums',
                    counts.ERROR > 0 ? 'bg-failed text-white' : 'bg-changing text-black',
                  )}
                >
                  {counts.ERROR + counts.WARN}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <Freshness
        updatedAt={lints.dataUpdatedAt}
        isFetching={lints.isFetching}
        onRefresh={() => void lints.refetch()}
      />
      <ErrorNotice error={lints.error} />

      <div role="tabpanel" className="grid gap-8">
        {!lints.data ? (
          !lints.error && <Skeleton className="h-64 w-full rounded-2xl" />
        ) : lints.data.length === 0 ? (
          <p className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-4 py-10 text-center text-muted-foreground">
            <CircleCheck className="size-6 text-live" aria-hidden />
            No {kind} issues found.
          </p>
        ) : (
          groupByLevel(lints.data).map(({ level, lints }) => (
            <section key={level} aria-labelledby={`level-${level}`} className="grid gap-3">
              <h2 id={`level-${level}`} className="flex items-center gap-2 text-lg font-semibold tracking-tight">
                <span aria-hidden className={cn('size-2.5 rounded-full', LEVELS[level].dot)} />
                {LEVELS[level].heading}
                <span className="text-sm font-normal text-muted-foreground tabular-nums">{lints.length}</span>
              </h2>
              <ul className="grid gap-3">
                {lints.map((lint) => (
                  <LintCard key={lint.cache_key} lint={lint} />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  )
}

function LintCard({ lint }: { lint: Lint }) {
  const object = affectedObject(lint)
  const fix = fixSql(lint)
  return (
    <li className="grid gap-3 rounded-2xl border bg-card p-4 sm:p-5">
      <div className="grid gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="font-semibold">{lint.title}</h3>
          <span className={cn('rounded-md border px-1.5 py-px text-[11px] font-medium', LEVELS[lint.level].badge)}>
            {lint.level}
          </span>
        </div>
        {object && (
          <p className="flex flex-wrap items-center gap-x-2 text-sm">
            <span className="font-mono break-all">{object.name}</span>
            {object.kind && <span className="text-muted-foreground">{object.kind}</span>}
          </p>
        )}
      </div>
      <p className="text-sm">
        <Ticks text={lint.detail} />
      </p>
      <p className="text-sm text-muted-foreground">{lint.description}</p>
      {fix && (
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold">Fix</h4>
            <CopyButton text={fix} label="Copy SQL" />
          </div>
          <pre className="rounded-xl border bg-muted/50 p-3 font-mono text-xs break-all whitespace-pre-wrap">{fix}</pre>
        </div>
      )}
      {/^https:\/\//.test(lint.remediation) && (
        <a
          href={lint.remediation}
          target="_blank"
          rel="noreferrer"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          How to fix
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
      )}
    </li>
  )
}

/** Lint details mark names with `backticks`; show those as code. */
function Ticks({ text }: { text: string }) {
  return text.split('`').map((part, i) =>
    i % 2 ? (
      <code key={i} className="rounded bg-muted px-1 py-px font-mono text-[0.9em] break-all">
        {part}
      </code>
    ) : (
      part
    ),
  )
}
