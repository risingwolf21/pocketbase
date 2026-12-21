import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Upload } from 'lucide-react'
import { useFunctions } from '@/api/hooks/functions'
import { ErrorNotice } from '@/components/ErrorNotice'
import { Freshness } from '@/components/Freshness'
import { SegmentTabs } from '@/components/SegmentTabs'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { DeploySheet } from '@/features/functions/DeploySheet'
import { FunctionDetail } from '@/features/functions/FunctionDetail'
import { FunctionList } from '@/features/functions/FunctionList'
import { Secrets } from '@/features/functions/Secrets'
import { useOnline } from '@/lib/online'

type FunctionsSearch = { tab?: 'secrets'; fn?: string }

export const Route = createFileRoute('/_app/projects/$ref/functions')({
  validateSearch: (search: Record<string, unknown>): FunctionsSearch => ({
    tab: search.tab === 'secrets' ? 'secrets' : undefined,
    fn: typeof search.fn === 'string' && search.fn ? search.fn : undefined,
  }),
  component: FunctionsPage,
})

function FunctionsPage() {
  const { ref } = Route.useParams()
  const { tab, fn } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const online = useOnline()
  const functions = useFunctions(ref)
  // undefined: closed; null: a new function; a slug: a new version of that function.
  const [deploying, setDeploying] = useState<string | null | undefined>(undefined)

  const open = (slug?: string) => void navigate({ search: { fn: slug } })
  const selected = fn ? functions.data?.find((f) => f.slug === fn) : undefined

  if (fn && !tab) {
    return (
      <div className="grid gap-4">
        <button
          type="button"
          onClick={() => open(undefined)}
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Functions
        </button>
        <h2 className="font-mono text-2xl font-semibold tracking-tight break-all">{fn}</h2>
        <ErrorNotice error={functions.error} />
        {selected ? (
          <FunctionDetail projectRef={ref} fn={selected} onDeleted={() => open(undefined)} onRedeploy={() => setDeploying(fn)} />
        ) : functions.data ? (
          <p className="rounded-2xl border border-dashed px-4 py-8 text-center text-muted-foreground">
            There is no function called {fn} in this project.
          </p>
        ) : (
          !functions.error && <Skeleton className="h-64 w-full rounded-2xl" />
        )}
        <DeploySheet
          projectRef={ref}
          open={deploying !== undefined}
          slug={deploying ?? undefined}
          onOpenChange={(o) => !o && setDeploying(undefined)}
          onDeployed={() => setDeploying(undefined)}
        />
      </div>
    )
  }

  return (
    <div className="grid gap-4">
      <SegmentTabs
        label="Edge functions"
        value={tab ?? 'functions'}
        onChange={(id) => void navigate({ search: { tab: id === 'secrets' ? 'secrets' : undefined }, replace: true })}
        tabs={[
          { id: 'functions', label: 'Functions' },
          { id: 'secrets', label: 'Secrets' },
        ]}
      />
      <div role="tabpanel" className="grid gap-4">
        {tab === 'secrets' ? (
          <Secrets projectRef={ref} />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Freshness
                updatedAt={functions.dataUpdatedAt}
                isFetching={functions.isFetching}
                onRefresh={() => void functions.refetch()}
              />
              <Button className="h-11 sm:h-9" disabled={!online} onClick={() => setDeploying(null)}>
                <Upload aria-hidden />
                Deploy
              </Button>
            </div>
            <ErrorNotice error={functions.error} />
            {functions.data ? (
              <FunctionList functions={functions.data} onOpen={open} />
            ) : (
              !functions.error && <Skeleton className="h-48 w-full rounded-2xl" />
            )}
          </>
        )}
      </div>
      <DeploySheet
        projectRef={ref}
        open={deploying !== undefined}
        slug={deploying ?? undefined}
        onOpenChange={(o) => !o && setDeploying(undefined)}
        onDeployed={(slug) => {
          setDeploying(undefined)
          open(slug)
        }}
      />
    </div>
  )
}
