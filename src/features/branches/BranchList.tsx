import { ChevronRight, GitBranch, GitPullRequest, Pin } from 'lucide-react'
import { isProductionBranch } from '@/api/hooks/branches'
import type { Branch } from '@/api/types'
import { ToneBadge } from '@/features/logs/LogDetail'
import { branchStatus } from '@/lib/branches'
import { timeAgo } from '@/lib/format'

export function BranchStatus({ status }: { status: Branch['status'] }) {
  const { label, tone } = branchStatus(status)
  return <ToneBadge tone={tone}>{label}</ToneBadge>
}

export function BranchList({ branches, onOpen }: { branches: Branch[]; onOpen: (branchRef: string) => void }) {
  return (
    <ul aria-label="Branches" className="divide-y overflow-hidden rounded-2xl border bg-card">
      {branches.map((b) => (
        <li key={b.id}>
          <button
            type="button"
            onClick={() => onOpen(b.project_ref)}
            className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/60 sm:px-5"
          >
            <span className="grid min-w-0 flex-1 gap-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="truncate font-mono text-[15px] font-medium">{b.name}</span>
                {isProductionBranch(b) ? (
                  <span className="rounded-md bg-accent px-1.5 py-px text-[11px] font-medium text-accent-foreground">
                    production
                  </span>
                ) : (
                  <BranchStatus status={b.status} />
                )}
              </span>
              <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                {b.git_branch && (
                  <span className="inline-flex min-w-0 items-center gap-1 font-mono">
                    <GitBranch className="size-3 shrink-0" aria-hidden />
                    <span className="truncate">{b.git_branch}</span>
                  </span>
                )}
                {b.pr_number != null && (
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <GitPullRequest className="size-3" aria-hidden />#{b.pr_number}
                  </span>
                )}
                {b.persistent && !isProductionBranch(b) && (
                  <span className="inline-flex items-center gap-1">
                    <Pin className="size-3" aria-hidden />
                    Persistent
                  </span>
                )}
                <span>Created {timeAgo(Date.parse(b.created_at))}</span>
              </span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  )
}
