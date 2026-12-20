import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ChevronRight, Globe, HardDrive, Lock } from 'lucide-react'
import { useBuckets } from '@/api/hooks/storage'
import { ErrorNotice } from '@/components/ErrorNotice'
import { Freshness } from '@/components/Freshness'
import { Skeleton } from '@/components/ui/skeleton'
import { ObjectBrowser } from '@/features/storage/ObjectBrowser'

type StorageSearch = { bucket?: string; path?: string }

/** A bucket or folder name that can go in a URL path: not empty, `.` or `..`. */
const isSegment = (name: string) => name !== '' && name !== '.' && name !== '..'

export const Route = createFileRoute('/_app/projects/$ref/storage')({
  validateSearch: (search: Record<string, unknown>): StorageSearch => {
    const bucket = typeof search.bucket === 'string' && isSegment(search.bucket) ? search.bucket : undefined
    // A folder path ends with a slash, and each folder in it has a name; anything else is ignored.
    const path =
      bucket && typeof search.path === 'string' && search.path.endsWith('/') && search.path.slice(0, -1).split('/').every(isSegment)
        ? search.path
        : undefined
    return { bucket, path }
  },
  component: StoragePage,
})

function StoragePage() {
  const { ref } = Route.useParams()
  const { bucket, path = '' } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const go = (search: StorageSearch) => void navigate({ search })

  if (bucket) {
    const folders = path.split('/').filter(Boolean)
    return (
      <div className="grid gap-4">
        <nav aria-label="Folder" className="flex flex-wrap items-center gap-1 text-sm">
          <Crumb onClick={() => go({})}>Buckets</Crumb>
          <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />
          <Crumb onClick={() => go({ bucket })} current={folders.length === 0}>
            {bucket}
          </Crumb>
          {folders.map((name, i) => (
            <span key={i} className="contents">
              <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />
              <Crumb
                onClick={() => go({ bucket, path: `${folders.slice(0, i + 1).join('/')}/` })}
                current={i === folders.length - 1}
              >
                {name}
              </Crumb>
            </span>
          ))}
        </nav>
        <ObjectBrowser
          key={`${bucket}/${path}`}
          projectRef={ref}
          bucket={bucket}
          prefix={path}
          onOpenFolder={(next) => go({ bucket, path: next })}
        />
      </div>
    )
  }

  return <Buckets projectRef={ref} onOpen={(name) => go({ bucket: name })} />
}

function Crumb({ children, onClick, current = false }: { children: React.ReactNode; onClick: () => void; current?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={current ? 'page' : undefined}
      className="rounded-md px-1.5 py-1 font-medium break-all text-muted-foreground hover:text-foreground aria-[current=page]:text-foreground"
    >
      {children}
    </button>
  )
}

function Buckets({ projectRef, onOpen }: { projectRef: string; onOpen: (name: string) => void }) {
  const buckets = useBuckets(projectRef)
  return (
    <div className="grid gap-4">
      <Freshness updatedAt={buckets.dataUpdatedAt} isFetching={buckets.isFetching} onRefresh={() => void buckets.refetch()} />
      <ErrorNotice error={buckets.error} />
      {!buckets.data ? (
        !buckets.error && <Skeleton className="h-48 w-full rounded-2xl" />
      ) : buckets.data.length === 0 ? (
        <p className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-4 py-10 text-center text-muted-foreground">
          <HardDrive className="size-6" aria-hidden />
          No storage buckets yet.
        </p>
      ) : (
        <ul aria-label="Buckets" className="divide-y overflow-hidden rounded-2xl border bg-card">
          {buckets.data.map((bucket) => (
            <li key={bucket.id}>
              <button
                type="button"
                onClick={() => onOpen(bucket.name)}
                className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/60 sm:px-5"
              >
                <HardDrive className="size-5 shrink-0 text-primary" aria-hidden />
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="truncate font-medium">{bucket.name}</span>
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    {bucket.public ? <Globe className="size-3" aria-hidden /> : <Lock className="size-3" aria-hidden />}
                    {bucket.public ? 'Public' : 'Private'}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
