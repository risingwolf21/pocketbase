import { useState } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { Check, ChevronRight, Copy, Pause, Play, RotateCw, ShieldCheck, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAdvisors } from '@/api/hooks/advisors'
import {
  TRANSITIONAL_STATUSES,
  useDeleteProject,
  useProject,
  useProjectAction,
  useProjectHealth,
  type ProjectAction,
} from '@/api/hooks/projects'
import type { Project } from '@/api/types'
import { ErrorNotice } from '@/components/ErrorNotice'
import { Freshness } from '@/components/Freshness'
import { OfflineNote } from '@/components/OfflineNote'
import { StatusDot } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmByName } from '@/features/projects/ConfirmByName'
import { isRunning } from '@/features/projects/status'
import { countByLevel } from '@/lib/advisors'
import { formatDate, regionName } from '@/lib/format'
import { useOnline } from '@/lib/online'
import { cn, phoneSheet } from '@/lib/utils'

export const Route = createFileRoute('/_app/projects/$ref/')({
  component: ProjectPage,
})

function ProjectPage() {
  const { ref } = Route.useParams()
  const project = useProject(ref)

  if (!project.data) {
    return project.error ? <ErrorNotice error={project.error} /> : <Skeleton className="h-48 w-full rounded-2xl" />
  }

  return (
    <div className="grid gap-8">
      <Freshness
        updatedAt={project.dataUpdatedAt}
        isFetching={project.isFetching}
        onRefresh={() => void project.refetch()}
      />
      <ErrorNotice error={project.error} />
      <Details project={project.data} />
      <Health project={project.data} />
      <AdvisorSummary project={project.data} />
      <Actions project={project.data} />
    </div>
  )
}

function Details({ project }: { project: Project }) {
  const rows: [string, React.ReactNode][] = [
    ['Region', `${regionName(project.region)} (${project.region})`],
    ['Postgres', project.database.version],
    ['Database host', <CopyText key="host" text={project.database.host} />],
    ['Project ref', <CopyText key="ref" text={project.ref} />],
    ['Created', formatDate(project.created_at)],
  ]
  return (
    <dl className="divide-y rounded-2xl border bg-card">
      {rows.map(([label, value]) => (
        <div key={label} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3 sm:px-5">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="min-w-0 text-right text-sm font-medium break-all">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function CopyText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      className="inline-flex max-w-full items-center gap-2 font-mono text-sm hover:text-primary"
      onClick={async () => {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }}
      aria-label={`Copy ${text}`}
    >
      <span className="truncate">{text}</span>
      {copied ? <Check className="size-3.5 shrink-0 text-live" /> : <Copy className="size-3.5 shrink-0" />}
    </button>
  )
}

const SERVICE_LABELS: Record<string, string> = {
  db: 'Database',
  auth: 'Auth',
  rest: 'REST API',
  realtime: 'Realtime',
  storage: 'Storage',
}

function Health({ project }: { project: Project }) {
  const running = isRunning(project.status)
  const health = useProjectHealth(project.ref, { enabled: running })

  return (
    <section aria-labelledby="health" className="grid gap-3">
      <h2 id="health" className="text-lg font-semibold tracking-tight">
        Service health
      </h2>
      {!running ? (
        <p className="text-muted-foreground">Health is checked while the project is running.</p>
      ) : health.error ? (
        <ErrorNotice error={health.error} />
      ) : !health.data ? (
        <Skeleton className="h-28 w-full rounded-2xl" />
      ) : (
        <ul className="divide-y rounded-2xl border bg-card">
          {health.data.services.map((service) => {
            const tone =
              service.status === 'ACTIVE_HEALTHY' ? 'live' : service.status === 'COMING_UP' ? 'changing' : 'failed'
            return (
              <li key={service.name} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 sm:px-5">
                <span className="text-sm text-muted-foreground">{SERVICE_LABELS[service.name] ?? service.name}</span>
                <span className="inline-flex items-center gap-2 text-sm font-medium">
                  <StatusDot tone={tone} />
                  {tone === 'live' ? 'Healthy' : tone === 'changing' ? 'Starting' : 'Unhealthy'}
                </span>
                {service.error && <span className="w-full text-xs text-failed">{service.error}</span>}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** Error and warning counts from both advisors, fetched only while this page is open and the project runs. */
function AdvisorSummary({ project }: { project: Project }) {
  const enabled = isRunning(project.status)
  const security = useAdvisors(project.ref, 'security', { enabled })
  const performance = useAdvisors(project.ref, 'performance', { enabled })
  if (!enabled) return null

  const loaded = security.data && performance.data
  const counts = loaded ? countByLevel([...security.data!, ...performance.data!]) : null
  const summary = !counts
    ? security.error || performance.error
      ? 'Open to see security and performance checks'
      : 'Checking…'
    : counts.ERROR + counts.WARN === 0
      ? 'No errors or warnings'
      : [counts.ERROR && plural(counts.ERROR, 'error'), counts.WARN && plural(counts.WARN, 'warning')]
          .filter(Boolean)
          .join(', ')

  return (
    <Link
      to="/projects/$ref/advisors"
      params={{ ref: project.ref }}
      className="flex items-center gap-3 rounded-2xl border bg-card px-4 py-3 transition-colors hover:bg-muted/60 sm:px-5"
    >
      <ShieldCheck className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="grid flex-1 gap-0.5">
        <span className="font-medium">Advisors</span>
        <span
          className={cn(
            'text-sm text-muted-foreground',
            counts?.ERROR ? 'text-failed' : counts?.WARN ? 'text-changing' : undefined,
          )}
        >
          {summary}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  )
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

type Pending = ProjectAction | 'delete' | null

function Actions({ project }: { project: Project }) {
  const online = useOnline()
  const navigate = useNavigate()
  const action = useProjectAction(project.ref)
  const remove = useDeleteProject()
  const [open, setOpen] = useState<Pending>(null)

  const busy = TRANSITIONAL_STATUSES.includes(project.status) || action.isPending
  const disabled = !online || busy
  const running = isRunning(project.status)

  function run(kind: ProjectAction, done: string) {
    action.mutate(kind, {
      onSuccess: () => {
        setOpen(null)
        toast.success(done)
      },
      onError: (e) => {
        setOpen(null)
        toast.error(e.message)
      },
    })
  }

  return (
    <section aria-labelledby="actions" className="grid gap-4">
      <h2 id="actions" className="text-lg font-semibold tracking-tight">
        Actions
      </h2>
      <OfflineNote />
      {busy && online && (
        <p className="text-sm text-muted-foreground">Actions come back once the project has finished changing.</p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        {running && (
          <ActionButton icon={RotateCw} disabled={disabled} onClick={() => setOpen('restart')}>
            Restart project
          </ActionButton>
        )}
        {running && (
          <ActionButton icon={Pause} disabled={disabled} onClick={() => setOpen('pause')}>
            Pause project
          </ActionButton>
        )}
        {project.status === 'INACTIVE' && (
          <ActionButton icon={Play} disabled={disabled} onClick={() => setOpen('restore')}>
            Restore project
          </ActionButton>
        )}
      </div>

      <div className="mt-4 grid gap-3 rounded-2xl border border-destructive/30 p-4 sm:p-5">
        <div className="grid gap-1">
          <h3 className="font-semibold">Delete project</h3>
          <p className="text-sm text-muted-foreground">
            Removes the project, its database and its files. This cannot be undone.
          </p>
        </div>
        <Button
          variant="destructive"
          className="h-11 w-full sm:h-9 sm:w-fit"
          disabled={!online || remove.isPending}
          onClick={() => setOpen('delete')}
        >
          <Trash2 aria-hidden />
          Delete project
        </Button>
      </div>

      <SimpleConfirm
        open={open === 'restart'}
        onOpenChange={(o) => setOpen(o ? 'restart' : null)}
        title={`Restart ${project.name}?`}
        description="Every service restarts. Connections drop for a minute or two."
        actionLabel="Restart project"
        pending={action.isPending}
        onConfirm={() => run('restart', `Restarting ${project.name}`)}
      />
      <SimpleConfirm
        open={open === 'restore'}
        onOpenChange={(o) => setOpen(o ? 'restore' : null)}
        title={`Restore ${project.name}?`}
        description="The project starts again. This takes a few minutes."
        actionLabel="Restore project"
        pending={action.isPending}
        onConfirm={() => run('restore', `Restoring ${project.name}`)}
      />
      <ConfirmByName
        open={open === 'pause'}
        onOpenChange={(o) => setOpen(o ? 'pause' : null)}
        name={project.name}
        title={`Pause ${project.name}?`}
        description="The database and APIs stop answering until you restore the project."
        actionLabel="Pause project"
        destructive={false}
        pending={action.isPending}
        onConfirm={() => run('pause', `Pausing ${project.name}`)}
      />
      <ConfirmByName
        open={open === 'delete'}
        onOpenChange={(o) => setOpen(o ? 'delete' : null)}
        name={project.name}
        title={`Delete ${project.name}?`}
        description="The project, its database and its files are removed for good."
        actionLabel="Delete project"
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(project.ref, {
            onSuccess: () => {
              toast.success(`Deleted ${project.name}`)
              void navigate({ to: '/' })
            },
            onError: (e) => {
              setOpen(null)
              toast.error(e.message)
            },
          })
        }
      />
    </section>
  )
}

function ActionButton({
  icon: Icon,
  children,
  ...props
}: React.ComponentProps<typeof Button> & { icon: React.ComponentType<{ className?: string }> }) {
  return (
    <Button variant="outline" className="h-12 justify-start gap-3 rounded-xl px-4 text-base sm:h-11" {...props}>
      <Icon className="size-5 text-primary" />
      {children}
    </Button>
  )
}

function SimpleConfirm({
  open,
  onOpenChange,
  title,
  description,
  actionLabel,
  pending,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  actionLabel: string
  pending: boolean
  onConfirm: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn(phoneSheet, 'gap-5')}>
        <DialogHeader className="text-left">
          <DialogTitle className="text-xl tracking-tight">{title}</DialogTitle>
          <DialogDescription className="text-base">{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 max-sm:flex-col-reverse">
          <Button variant="outline" className="h-11 sm:h-9" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button className="h-11 sm:h-9" disabled={pending} onClick={onConfirm}>
            {actionLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
