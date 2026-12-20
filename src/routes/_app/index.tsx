import { Link, createFileRoute } from '@tanstack/react-router'
import { ChevronRight, Plus } from 'lucide-react'
import { useOverview, useProjectHealth, type OrgGroup } from '@/api/hooks/projects'
import type { Project } from '@/api/types'
import { ErrorNotice } from '@/components/ErrorNotice'
import { Freshness } from '@/components/Freshness'
import { StatusDot } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { isRunning, projectStatus } from '@/features/projects/status'
import { regionName } from '@/lib/format'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_app/')({
  component: OverviewPage,
})

function OverviewPage() {
  const overview = useOverview()
  const projects = overview.groups.flatMap((g) => g.projects)

  return (
    <div className="grid gap-10">
      <header className="grid gap-3">
        <h1 className="text-[2.25rem] leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl">
          {overview.isPending ? 'Loading your projects…' : headline(projects)}
        </h1>
        <Freshness
          updatedAt={overview.dataUpdatedAt}
          isFetching={overview.isFetching}
          onRefresh={() => void overview.refetch()}
        />
      </header>

      <ErrorNotice error={overview.error} />

      {overview.isPending ? (
        <ListSkeleton />
      ) : (
        overview.groups.map((group) => <OrgSection key={group.org.slug} group={group} />)
      )}

      {overview.isSuccess && overview.groups.length === 0 && (
        <p className="text-muted-foreground">This token cannot see any organisations.</p>
      )}
    </div>
  )
}

/** The page headline is the state of the account, said in one sentence. */
function headline(projects: Project[]): string {
  if (projects.length === 0) return 'No projects yet.'
  const counts = { live: 0, changing: 0, stopped: 0, failed: 0 }
  for (const p of projects) counts[projectStatus(p.status).tone]++
  const parts = [
    counts.live && `${counts.live} live`,
    counts.changing && `${counts.changing} changing`,
    counts.stopped && `${counts.stopped} paused`,
    counts.failed && `${counts.failed} need${counts.failed === 1 ? 's' : ''} attention`,
  ].filter(Boolean) as string[]
  const noun = projects.length === 1 ? 'project' : 'projects'
  return `${projects.length} ${noun}: ${parts.join(', ')}.`
}

function OrgSection({ group }: { group: OrgGroup }) {
  return (
    <section aria-labelledby={`org-${group.org.slug}`} className="grid gap-3">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={`org-${group.org.slug}`} className="text-lg font-semibold tracking-tight">
          {group.org.name}
        </h2>
        <span className="text-sm text-muted-foreground tabular-nums">
          {group.projects.length} {group.projects.length === 1 ? 'project' : 'projects'}
        </span>
      </div>
      {group.projects.length === 0 ? (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed px-5 py-6">
          <p className="text-muted-foreground">No projects in {group.org.name} yet.</p>
          <Button asChild variant="outline" size="sm">
            <Link to="/projects/new" search={{ org: group.org.slug }}>
              <Plus aria-hidden />
              Create project
            </Link>
          </Button>
        </div>
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
          {group.projects.map((project) => (
            <ProjectRow key={project.ref} project={project} />
          ))}
        </ul>
      )}
    </section>
  )
}

function ProjectRow({ project }: { project: Project }) {
  const { label, tone } = projectStatus(project.status)
  const running = isRunning(project.status)
  const health = useProjectHealth(project.ref, { enabled: running })

  let healthText: string | null = null
  if (running && health.data) {
    healthText =
      health.data.overall === 'healthy'
        ? 'All services healthy'
        : health.data.overall === 'coming_up'
          ? 'Services starting'
          : `${health.data.unhealthy.join(', ')} unhealthy`
  }

  return (
    <li>
      <Link
        to="/projects/$ref"
        params={{ ref: project.ref }}
        className="group relative flex items-center gap-4 px-4 py-4 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none sm:px-5"
      >
        <span
          aria-hidden
          className={cn(
            'absolute inset-y-3 left-0 w-1 rounded-r-full',
            tone === 'live' && 'bg-live',
            tone === 'changing' && 'bg-changing',
            tone === 'stopped' && 'bg-stopped/50',
            tone === 'failed' && 'bg-failed',
          )}
        />
        <div className="grid min-w-0 flex-1 gap-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-base font-semibold">{project.name}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 text-foreground/80">
              <StatusDot tone={tone} />
              {label}
            </span>
            <span>{regionName(project.region)}</span>
            {healthText && (
              <span className={cn(health.data?.overall === 'unhealthy' && 'text-failed')}>{healthText}</span>
            )}
          </div>
        </div>
        <ChevronRight
          className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
          aria-hidden
        />
      </Link>
    </li>
  )
}

function ListSkeleton() {
  return (
    <div className="grid gap-3" aria-hidden>
      <Skeleton className="h-6 w-40" />
      <div className="divide-y rounded-2xl border">
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid gap-2 px-5 py-4">
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  )
}
