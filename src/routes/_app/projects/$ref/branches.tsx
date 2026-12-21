import { useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ExternalLink, GitBranch, Plus } from 'lucide-react'
import { useBranches } from '@/api/hooks/branches'
import { ErrorNotice } from '@/components/ErrorNotice'
import { Freshness } from '@/components/Freshness'
import { OfflineNote } from '@/components/OfflineNote'
import { SegmentTabs } from '@/components/SegmentTabs'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Backups } from '@/features/branches/Backups'
import { BranchDetail } from '@/features/branches/BranchDetail'
import { BranchList } from '@/features/branches/BranchList'
import { CreateBranchSheet } from '@/features/branches/CreateBranchSheet'
import { Migrations } from '@/features/branches/Migrations'
import { useOnline } from '@/lib/online'

type Tab = 'branches' | 'migrations' | 'backups'
type BranchesSearch = { tab?: Exclude<Tab, 'branches'>; branch?: string }

export const Route = createFileRoute('/_app/projects/$ref/branches')({
  validateSearch: (search: Record<string, unknown>): BranchesSearch => ({
    tab: search.tab === 'migrations' || search.tab === 'backups' ? search.tab : undefined,
    branch: typeof search.branch === 'string' && search.branch ? search.branch : undefined,
  }),
  component: BranchesPage,
})

function BranchesPage() {
  const { ref } = Route.useParams()
  const { tab, branch } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const online = useOnline()
  const branches = useBranches(ref)
  const [creating, setCreating] = useState(false)

  const open = (branchRef?: string) => void navigate({ search: { branch: branchRef } })
  const selected = branch ? branches.data?.branches.find((b) => b.project_ref === branch) : undefined

  if (branch && !tab) {
    return (
      <div className="grid gap-4">
        <button
          type="button"
          onClick={() => open(undefined)}
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Branches
        </button>
        <h2 className="font-mono text-2xl font-semibold tracking-tight break-all">{selected?.name ?? branch}</h2>
        <ErrorNotice error={branches.error} />
        {selected ? (
          <BranchDetail key={selected.project_ref} projectRef={ref} branch={selected} onDeleted={() => open(undefined)} />
        ) : branches.data ? (
          <p className="rounded-2xl border border-dashed px-4 py-8 text-center text-muted-foreground">
            This project has no branch {branch}. It may still be starting; refresh in a moment.
          </p>
        ) : (
          !branches.error && <Skeleton className="h-64 w-full rounded-2xl" />
        )}
      </div>
    )
  }

  return (
    <div className="grid gap-4">
      <SegmentTabs
        label="Branches and database history"
        value={tab ?? 'branches'}
        onChange={(id) => void navigate({ search: { tab: id === 'branches' ? undefined : id }, replace: true })}
        tabs={[
          { id: 'branches', label: 'Branches' },
          { id: 'migrations', label: 'Migrations' },
          { id: 'backups', label: 'Backups' },
        ]}
      />
      <div role="tabpanel" className="grid gap-4">
        {tab === 'migrations' ? (
          <Migrations projectRef={ref} />
        ) : tab === 'backups' ? (
          <Backups projectRef={ref} />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Freshness
                updatedAt={branches.dataUpdatedAt}
                isFetching={branches.isFetching}
                onRefresh={() => void branches.refetch()}
              />
              <Button className="h-11 sm:h-9" disabled={!online} onClick={() => setCreating(true)}>
                <Plus aria-hidden />
                New branch
              </Button>
            </div>
            <OfflineNote />
            <ErrorNotice error={branches.error} />
            {!branches.data ? (
              !branches.error && <Skeleton className="h-48 w-full rounded-2xl" />
            ) : !branches.data.enabled ? (
              <BranchingOff projectRef={ref} />
            ) : (
              <BranchList branches={branches.data.branches} onOpen={open} />
            )}
          </>
        )}
      </div>
      <CreateBranchSheet
        projectRef={ref}
        open={creating}
        onOpenChange={setCreating}
        onCreated={(branchRef) => {
          setCreating(false)
          open(branchRef)
        }}
      />
    </div>
  )
}

function BranchingOff({ projectRef }: { projectRef: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed px-4 py-10 text-center">
      <GitBranch className="size-6 text-muted-foreground" aria-hidden />
      <div className="grid gap-1">
        <p className="font-medium">Branching is not turned on for this project</p>
        <p className="max-w-prose text-sm text-muted-foreground">
          Preview branches give each change its own database to try migrations on. Whether branching is available
          depends on your plan; you can turn it on in the Supabase dashboard.
        </p>
      </div>
      <a
        href={`https://supabase.com/dashboard/project/${projectRef}/branches`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        Branching in the dashboard
        <ExternalLink className="size-3.5" aria-hidden />
      </a>
    </div>
  )
}
