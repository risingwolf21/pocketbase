import { Link, Outlet, createFileRoute } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useProject } from '@/api/hooks/projects'
import { overviewSection, projectSections } from '@/app/nav'
import { StatusBadge } from '@/components/StatusBadge'
import { Skeleton } from '@/components/ui/skeleton'

export const Route = createFileRoute('/_app/projects/$ref')({
  component: ProjectLayout,
})

function ProjectLayout() {
  const { ref } = Route.useParams()
  const project = useProject(ref)

  return (
    <div className="grid gap-6">
      <div className="grid gap-3">
        <Link
          to="/"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Projects
        </Link>
        <div className="grid gap-2">
          {project.data ? (
            <h1 className="text-3xl leading-tight font-bold tracking-tight break-words sm:text-4xl">
              {project.data.name}
            </h1>
          ) : (
            <Skeleton className="h-9 w-2/3" />
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {project.data && <StatusBadge status={project.data.status} />}
            <span className="font-mono text-sm text-muted-foreground">{ref}</span>
          </div>
        </div>
      </div>

      <nav
        aria-label="Project sections"
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:hidden"
      >
        <Link to="/projects/$ref" params={{ ref }} activeOptions={{ exact: true }} className={chip}>
          {overviewSection.label}
        </Link>
        {projectSections.map((s) => (
          <Link key={s.slug} to="/projects/$ref/$section" params={{ ref, section: s.slug }} className={chip}>
            {s.label}
          </Link>
        ))}
      </nav>

      <Outlet />
    </div>
  )
}

const chip =
  'shrink-0 rounded-full border px-4 py-2 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors data-[status=active]:border-primary data-[status=active]:bg-primary data-[status=active]:text-primary-foreground'
