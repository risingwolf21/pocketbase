import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { Activity, ExternalLink, Receipt } from 'lucide-react'
import { useProject } from '@/api/hooks/projects'
import { useApiCounts, useApiRequestsCount } from '@/api/hooks/usage'
import { ErrorNotice } from '@/components/ErrorNotice'
import { Freshness } from '@/components/Freshness'
import { SegmentTabs } from '@/components/SegmentTabs'
import { Skeleton } from '@/components/ui/skeleton'
import { DiskCard } from '@/features/usage/DiskCard'
import { RequestsChart } from '@/features/usage/RequestsChart'
import { USAGE_INTERVALS, compactNumber, isUsageInterval, serviceTotals, type UsageInterval } from '@/lib/usage'

const DEFAULT_INTERVAL: UsageInterval = '1day'

export const Route = createFileRoute('/_app/projects/$ref/usage')({
  validateSearch: (search: Record<string, unknown>): { interval?: UsageInterval } => ({
    interval: isUsageInterval(search.interval) && search.interval !== DEFAULT_INTERVAL ? search.interval : undefined,
  }),
  component: UsagePage,
})

function UsagePage() {
  const { ref } = Route.useParams()
  const { interval = DEFAULT_INTERVAL } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const counts = useApiCounts(ref, interval)
  const requests = useApiRequestsCount(ref)
  const project = useProject(ref)
  const series = counts.data ?? []
  const windowTotal = series.reduce((sum, p) => sum + p.total, 0)
  const services = serviceTotals(series)
  const label = USAGE_INTERVALS.find((i) => i.id === interval)!.label

  return (
    <div className="grid gap-6">
      <div className="grid gap-3">
        <SegmentTabs
          label="Time window"
          value={interval}
          onChange={(id) => void navigate({ search: { interval: id === DEFAULT_INTERVAL ? undefined : id }, replace: true })}
          tabs={USAGE_INTERVALS.map((i) => ({ id: i.id, label: i.label }))}
        />
        <Freshness
          updatedAt={counts.dataUpdatedAt}
          isFetching={counts.isFetching || requests.isFetching}
          onRefresh={() => {
            void counts.refetch()
            void requests.refetch()
          }}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <StatTile label={`Requests, last ${label}`} value={counts.data ? compactNumber(windowTotal) : counts.error ? '–' : undefined} />
        <StatTile label="API requests count" value={requests.data !== undefined ? compactNumber(requests.data) : requests.error ? '–' : undefined} hint="As reported by Supabase's usage API" />
      </div>
      <ErrorNotice error={requests.error} />

      <section aria-labelledby="requests-heading" className="grid gap-4 rounded-2xl border bg-card p-4 sm:p-5">
        <h2 id="requests-heading" className="inline-flex items-center gap-2 text-lg font-semibold tracking-tight">
          <Activity className="size-4 text-muted-foreground" aria-hidden />
          API requests
        </h2>
        <ErrorNotice error={counts.error} />
        {!counts.data ? (
          !counts.error && <Skeleton className="h-52 w-full rounded-xl" />
        ) : series.length === 0 ? (
          <p className="rounded-xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
            No requests in the last {label}.
          </p>
        ) : (
          <>
            <RequestsChart series={series} interval={interval} dimmed={counts.isPlaceholderData} />
            <div className="grid gap-2.5 border-t pt-4">
              <h3 className="text-sm font-semibold">By service</h3>
              <ul aria-label="Requests by service" className="grid gap-2.5">
                {services.map((s) => (
                  <li key={s.id} className="grid grid-cols-[5rem_1fr_auto] items-center gap-3 text-sm">
                    <span className="text-muted-foreground">{s.label}</span>
                    <span className="h-2 overflow-hidden rounded-full bg-primary/10" aria-hidden>
                      <span
                        className="block h-full rounded-full bg-primary"
                        style={{ width: `${windowTotal ? (s.total / windowTotal) * 100 : 0}%` }}
                      />
                    </span>
                    <span className="font-medium tabular-nums">{compactNumber(s.total)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </section>

      <DiskCard projectRef={ref} />

      <section aria-labelledby="billing-heading" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4 sm:p-5">
        <div className="grid gap-1">
          <h2 id="billing-heading" className="inline-flex items-center gap-2 text-lg font-semibold tracking-tight">
            <Receipt className="size-4 text-muted-foreground" aria-hidden />
            Billing &amp; invoices
          </h2>
          <p className="text-sm text-muted-foreground">Plan, spend and invoices are in the Supabase dashboard.</p>
        </div>
        {project.data?.organization_slug && (
          <a
            href={`https://supabase.com/dashboard/org/${encodeURIComponent(project.data.organization_slug)}/billing`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-11 items-center gap-1.5 rounded-md border px-4 text-sm font-medium hover:bg-muted sm:h-9"
          >
            Open billing
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
      </section>
    </div>
  )
}

function StatTile({ label, value, hint }: { label: string; value: string | undefined; hint?: string }) {
  return (
    <div className="grid content-start gap-1 rounded-2xl border bg-card p-4">
      <span className="text-sm text-muted-foreground">{label}</span>
      {value !== undefined ? <span className="text-3xl font-semibold tracking-tight">{value}</span> : <Skeleton className="h-9 w-20" />}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </div>
  )
}
