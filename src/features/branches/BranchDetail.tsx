import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowUpRight, FileDiff, GitMerge, RotateCcw, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { isProductionBranch, useBranchAction, useBranchDiff, useDeleteBranch } from '@/api/hooks/branches'
import type { Branch } from '@/api/types'
import { CopyButton } from '@/components/CopyButton'
import { ErrorNotice } from '@/components/ErrorNotice'
import { OfflineNote } from '@/components/OfflineNote'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmByName } from '@/features/projects/ConfirmByName'
import { timeAgo } from '@/lib/format'
import { useOnline } from '@/lib/online'
import { BranchStatus } from './BranchList'

/** One branch: details, its schema diff against production, and merge, push, reset and delete. */
export function BranchDetail({ projectRef, branch, onDeleted }: { projectRef: string; branch: Branch; onDeleted: () => void }) {
  const online = useOnline()
  const act = useBranchAction(projectRef)
  const remove = useDeleteBranch(projectRef)
  const [confirming, setConfirming] = useState<'merge' | 'reset' | 'delete' | null>(null)
  const ownProject = branch.project_ref !== projectRef
  const production = isProductionBranch(branch)
  const busy = act.isPending || remove.isPending

  const rows: [string, ReactNode][] = [
    ...(production ? [] : [['Status', <BranchStatus key="s" status={branch.status} />] as [string, ReactNode]]),
    ...(branch.preview_project_status
      ? [['Project', <StatusBadge key="p" status={branch.preview_project_status} />] as [string, ReactNode]]
      : []),
    ['Git branch', branch.git_branch ? <span className="font-mono">{branch.git_branch}</span> : 'None'],
    ...(branch.pr_number != null ? [['Pull request', `#${branch.pr_number}`] as [string, ReactNode]] : []),
    ['Persistent', branch.persistent ? 'Yes' : 'No'],
    ['Created', new Date(branch.created_at).toLocaleString()],
    ['Updated', timeAgo(Date.parse(branch.updated_at))],
    ...(branch.deletion_scheduled_at
      ? [['Deletion scheduled', new Date(branch.deletion_scheduled_at).toLocaleString()] as [string, ReactNode]]
      : []),
  ]

  function run(action: 'merge' | 'push' | 'reset', done: string) {
    act.mutate(
      { action, branch },
      {
        onSuccess: () => {
          toast.success(done)
          setConfirming(null)
        },
        onError: (e) => toast.error(e.message),
      },
    )
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-3 rounded-2xl border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 font-mono text-sm break-all text-muted-foreground">{branch.project_ref}</span>
          <CopyButton text={branch.project_ref} label="Copy ref" />
        </div>
        <dl className="divide-y">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="min-w-0 text-right text-sm font-medium break-all">{value}</dd>
            </div>
          ))}
        </dl>
        {ownProject && (
          <Link
            to="/projects/$ref"
            params={{ ref: branch.project_ref }}
            className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Open branch project
            <ArrowUpRight className="size-3.5" aria-hidden />
          </Link>
        )}
      </div>

      {production ? (
        <p className="rounded-2xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          This is the production branch. Other branches merge into it.
        </p>
      ) : (
        <>
          <BranchDiff projectRef={projectRef} branchRef={branch.project_ref} />

          <div className="grid gap-3">
            <OfflineNote />
            <ErrorNotice error={act.error} />
            <div className="flex flex-wrap gap-2">
              <Button className="h-11 sm:h-9" disabled={!online || busy} onClick={() => setConfirming('merge')}>
                <GitMerge aria-hidden />
                Merge
              </Button>
              <Button
                variant="outline"
                className="h-11 sm:h-9"
                disabled={!online || busy}
                onClick={() => run('push', `Pushing ${branch.name}`)}
              >
                <Upload aria-hidden />
                Push
              </Button>
              <Button
                variant="outline"
                className="h-11 sm:h-9"
                disabled={!online || busy}
                onClick={() => setConfirming('reset')}
              >
                <RotateCcw aria-hidden />
                Reset
              </Button>
              <Button
                variant="outline"
                className="h-11 text-destructive sm:h-9"
                disabled={!online || busy}
                onClick={() => setConfirming('delete')}
              >
                <Trash2 aria-hidden />
                Delete branch
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Merge applies this branch&rsquo;s changes, such as its migrations, to production. Push applies the
              branch&rsquo;s pending migrations to the branch itself. Each starts a workflow that can take a while.
            </p>
          </div>
        </>
      )}

      <ConfirmByName
        open={confirming === 'merge'}
        onOpenChange={(o) => !o && setConfirming(null)}
        name={branch.name}
        title={`Merge ${branch.name} into production?`}
        description="This branch's changes, such as its migrations, are applied to the production database. This cannot be undone from Supadeck."
        actionLabel="Merge"
        pending={act.isPending}
        onConfirm={() => run('merge', `Merging ${branch.name} into production`)}
      />
      <ConfirmByName
        open={confirming === 'reset'}
        onOpenChange={(o) => !o && setConfirming(null)}
        name={branch.name}
        title={`Reset ${branch.name}?`}
        description="The branch database is reset and its migrations run again. Data and changes made directly on the branch are lost."
        actionLabel="Reset branch"
        pending={act.isPending}
        onConfirm={() => run('reset', `Resetting ${branch.name}`)}
      />
      <ConfirmByName
        open={confirming === 'delete'}
        onOpenChange={(o) => !o && setConfirming(null)}
        name={branch.name}
        title={`Delete ${branch.name}?`}
        description="The branch and its database are removed. The production branch is not changed."
        actionLabel="Delete"
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(branch, {
            onSuccess: () => {
              toast.success(`Deleted ${branch.name}`)
              setConfirming(null)
              onDeleted()
            },
            onError: (e) => toast.error(e.message),
          })
        }
      />
    </div>
  )
}

/** The schema diff is computed on request: it can take a while, so it waits for a tap. */
function BranchDiff({ projectRef, branchRef }: { projectRef: string; branchRef: string }) {
  const [wanted, setWanted] = useState(false)
  const diff = useBranchDiff(projectRef, branchRef, { enabled: wanted })

  return (
    <section aria-labelledby="branch-diff" className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 id="branch-diff" className="text-lg font-semibold tracking-tight">
          Changes against production
        </h3>
        {diff.data?.trim() && <CopyButton text={diff.data} label="Copy SQL" />}
      </div>
      {!wanted ? (
        <Button variant="outline" className="h-11 w-fit sm:h-9" onClick={() => setWanted(true)}>
          <FileDiff aria-hidden />
          Show diff
        </Button>
      ) : diff.error ? (
        <ErrorNotice error={diff.error} />
      ) : diff.data === undefined ? (
        <Skeleton className="h-32 w-full rounded-2xl" />
      ) : diff.data.trim() ? (
        <pre className="max-h-[60dvh] overflow-auto rounded-2xl border bg-muted/50 p-4 font-mono text-xs leading-relaxed">
          {diff.data}
        </pre>
      ) : (
        <p className="rounded-2xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          No schema differences.
        </p>
      )}
    </section>
  )
}
