import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError, unwrap } from '../client'
import type { Branch } from '../types'
import { useApi } from '../useApi'
import { doNotPersist } from './dataPlane'

/** Branching is on when the project has branches: turning it on creates the default (production) branch. */
export type BranchList = { enabled: boolean; branches: Branch[] }

export type BranchAction = 'merge' | 'push' | 'reset'

export const branchKeys = {
  list: (ref: string) => ['projects', ref, 'branches'] as const,
  diff: (ref: string, branchRef: string) => ['projects', ref, 'branches', branchRef, 'diff'] as const,
}

/**
 * A refusal that only means preview branching is off for the project: a 400, 404 or 422 whose message says
 * branching is not enabled. Anything else (a missing project, a permission error, a bad gateway) is a real error.
 */
export function isBranchingOff(error: unknown) {
  if (!(error instanceof ApiError) || error.kind !== 'http') return false
  if (error.status !== 400 && error.status !== 404 && error.status !== 422) return false
  return /branch/i.test(error.message) && /not (been )?enabled|disabled/i.test(error.message)
}

/** The production (default) branch is never merged, pushed, reset or deleted from Supadeck. */
export function isProductionBranch(branch: Pick<Branch, 'is_default' | 'project_ref' | 'parent_project_ref'>) {
  return branch.is_default || branch.project_ref === branch.parent_project_ref
}

function refuseProduction(branch: Branch) {
  if (isProductionBranch(branch)) throw new Error('The production branch cannot be changed from here.')
}

/** The project's branches: the default branch first, then newest first. */
export function useBranches(ref: string) {
  const api = useApi()
  return useQuery({
    queryKey: branchKeys.list(ref),
    queryFn: async (): Promise<BranchList> => {
      try {
        const list = await unwrap(api.GET('/v1/projects/{ref}/branches', { params: { path: { ref } } }))
        const branches = [...list].sort(
          (a, b) => Number(b.is_default) - Number(a.is_default) || b.created_at.localeCompare(a.created_at),
        )
        return { enabled: branches.length > 0, branches }
      } catch (error) {
        if (isBranchingOff(error)) return { enabled: false, branches: [] }
        throw error
      }
    },
  })
}

export type CreateBranchInput = { name: string; gitBranch?: string; persistent: boolean }

export function useCreateBranch(ref: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ name, gitBranch, persistent }: CreateBranchInput) => {
      const git = gitBranch?.trim()
      return unwrap(
        api.POST('/v1/projects/{ref}/branches', {
          params: { path: { ref } },
          body: { branch_name: name.trim(), ...(git ? { git_branch: git } : {}), persistent },
        }),
      )
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: branchKeys.list(ref), exact: true }),
  })
}

/** Merge into production, push (rerun migrations), or reset a branch. Each starts a workflow run. */
export function useBranchAction(ref: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ action, branch }: { action: BranchAction; branch: Branch }) => {
      refuseProduction(branch)
      const options = { params: { path: { branch_id_or_ref: branch.project_ref } }, body: {} }
      if (action === 'merge') return unwrap(api.POST('/v1/branches/{branch_id_or_ref}/merge', options))
      if (action === 'push') return unwrap(api.POST('/v1/branches/{branch_id_or_ref}/push', options))
      return unwrap(api.POST('/v1/branches/{branch_id_or_ref}/reset', options))
    },
    onSuccess: (_data, { branch }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: branchKeys.list(ref), exact: true }),
        queryClient.invalidateQueries({ queryKey: branchKeys.diff(ref, branch.project_ref) }),
      ]),
  })
}

export function useDeleteBranch(ref: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (branch: Branch) => {
      refuseProduction(branch)
      return unwrap(
        api.DELETE('/v1/branches/{branch_id_or_ref}', { params: { path: { branch_id_or_ref: branch.project_ref } } }),
      )
    },
    onSuccess: (_data, { project_ref: branchRef }) => {
      queryClient.setQueryData<BranchList>(branchKeys.list(ref), (list) =>
        list && { ...list, branches: list.branches.filter((b) => b.project_ref !== branchRef) },
      )
      queryClient.removeQueries({ queryKey: branchKeys.diff(ref, branchRef) })
    },
  })
}

/** The SQL that would bring production up to this branch. Not persisted: it can be long and goes stale. */
export function useBranchDiff(ref: string, branchRef: string, { enabled = true } = {}) {
  const api = useApi()
  return useQuery({
    queryKey: branchKeys.diff(ref, branchRef),
    enabled,
    meta: doNotPersist,
    queryFn: () =>
      unwrap(
        api.GET('/v1/branches/{branch_id_or_ref}/diff', {
          params: { path: { branch_id_or_ref: branchRef } },
          parseAs: 'text',
        }),
      ),
  })
}
