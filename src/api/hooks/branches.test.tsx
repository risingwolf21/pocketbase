import { http, HttpResponse } from 'msw'
import { act, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { API, server } from '@/test/msw'
import { renderHookWithClient } from '@/test/utils'
import { saveToken } from '@/lib/settings'
import type { Branch } from '@/api/types'
import {
  branchKeys,
  useBranchAction,
  useBranchDiff,
  useBranches,
  useCreateBranch,
  useDeleteBranch,
} from './branches'

beforeEach(() => saveToken('sbp_test'))

const branch = (over: Record<string, unknown> = {}) => ({
  id: 'b-main',
  name: 'main',
  project_ref: 'r1',
  parent_project_ref: 'r1',
  is_default: true,
  persistent: true,
  status: 'MIGRATIONS_PASSED',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  with_data: false,
  ...over,
})

const feature = branch({
  id: 'b-feat',
  name: 'feature-x',
  project_ref: 'featref',
  is_default: false,
  persistent: false,
  git_branch: 'feature/x',
  created_at: '2026-12-10T00:00:00Z',
})

describe('useBranches', () => {
  it('lists the default branch first, then the newest', async () => {
    const older = branch({ id: 'b-old', name: 'old', project_ref: 'oldref', is_default: false, created_at: '2026-12-02T00:00:00Z' })
    server.use(http.get(`${API}/v1/projects/r1/branches`, () => HttpResponse.json([older, feature, branch()])))
    const { result } = renderHookWithClient(() => useBranches('r1'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.enabled).toBe(true)
    expect(result.current.data?.branches.map((b) => b.name)).toEqual(['main', 'feature-x', 'old'])
  })

  it('reports branching as off when there are no branches', async () => {
    server.use(http.get(`${API}/v1/projects/r1/branches`, () => HttpResponse.json([])))
    const { result } = renderHookWithClient(() => useBranches('r1'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual({ enabled: false, branches: [] })
  })

  it('reports branching as off when the API says it is not enabled', async () => {
    server.use(
      http.get(`${API}/v1/projects/r1/branches`, () =>
        HttpResponse.json({ message: 'Preview branching is not enabled for this project.' }, { status: 422 }),
      ),
    )
    const { result } = renderHookWithClient(() => useBranches('r1'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual({ enabled: false, branches: [] })
  })

  it('surfaces a not-found error rather than reading it as branching off', async () => {
    server.use(
      http.get(`${API}/v1/projects/r1/branches`, () => HttpResponse.json({ message: 'Branch not found' }, { status: 404 })),
    )
    const { result } = renderHookWithClient(() => useBranches('r1'))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.message).toBe('Branch not found')
  })

  it('surfaces other errors', async () => {
    server.use(
      http.get(`${API}/v1/projects/r1/branches`, () => HttpResponse.json({ message: 'Forbidden resource' }, { status: 403 })),
    )
    const { result } = renderHookWithClient(() => useBranches('r1'))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.message).toBe('Forbidden resource')
  })
})

describe('branch mutations', () => {
  it('creates a branch with only the fields given, and refetches the list', async () => {
    let body: unknown
    let listed = 0
    server.use(
      http.post(`${API}/v1/projects/r1/branches`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(feature, { status: 201 })
      }),
      http.get(`${API}/v1/projects/r1/branches`, () => {
        listed++
        return HttpResponse.json([branch()])
      }),
    )
    const { result } = renderHookWithClient(() => ({ create: useCreateBranch('r1'), list: useBranches('r1') }))
    await waitFor(() => expect(listed).toBe(1))
    await act(() => result.current.create.mutateAsync({ name: ' feature-x ', gitBranch: ' ', persistent: false }))
    expect(body).toEqual({ branch_name: 'feature-x', persistent: false })
    await waitFor(() => expect(listed).toBe(2))
  })

  it('sends the git branch when there is one', async () => {
    let body: unknown
    server.use(
      http.post(`${API}/v1/projects/r1/branches`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(feature, { status: 201 })
      }),
      http.get(`${API}/v1/projects/r1/branches`, () => HttpResponse.json([])),
    )
    const { result } = renderHookWithClient(() => useCreateBranch('r1'))
    await act(() => result.current.mutateAsync({ name: 'feature-x', gitBranch: 'feature/x', persistent: true }))
    expect(body).toEqual({ branch_name: 'feature-x', git_branch: 'feature/x', persistent: true })
  })

  it.each(['merge', 'push', 'reset'] as const)('%ss a branch by its project ref', async (action) => {
    let hit: unknown
    server.use(
      http.post(`${API}/v1/branches/featref/${action}`, async ({ request }) => {
        hit = await request.json()
        return HttpResponse.json({ workflow_run_id: 'run-1', message: 'ok' }, { status: 201 })
      }),
      http.get(`${API}/v1/projects/r1/branches`, () => HttpResponse.json([])),
    )
    const { result } = renderHookWithClient(() => useBranchAction('r1'))
    await act(() => result.current.mutateAsync({ action, branch: feature as Branch }))
    expect(hit).toEqual({})
  })

  it('refuses to merge, push, reset or delete the production branch without calling the API', async () => {
    let hits = 0
    server.use(
      http.post(`${API}/v1/branches/r1/:action`, () => {
        hits++
        return HttpResponse.json({ workflow_run_id: 'run-1', message: 'ok' }, { status: 201 })
      }),
      http.delete(`${API}/v1/branches/r1`, () => {
        hits++
        return HttpResponse.json({ message: 'ok' })
      }),
    )
    const { result } = renderHookWithClient(() => ({ act: useBranchAction('r1'), remove: useDeleteBranch('r1') }))
    const production = branch() as Branch
    for (const action of ['merge', 'push', 'reset'] as const) {
      await expect(result.current.act.mutateAsync({ action, branch: production })).rejects.toThrow(/production/)
    }
    await expect(result.current.remove.mutateAsync(production)).rejects.toThrow(/production/)
    expect(hits).toBe(0)
  })

  it('deletes a branch and drops it from the list', async () => {
    server.use(http.delete(`${API}/v1/branches/featref`, () => HttpResponse.json({ message: 'ok' })))
    const { result, client } = renderHookWithClient(() => useDeleteBranch('r1'))
    client.setQueryData(branchKeys.list('r1'), { enabled: true, branches: [branch(), feature] })
    await act(() => result.current.mutateAsync(feature as Branch))
    expect(client.getQueryData(branchKeys.list('r1'))).toEqual({ enabled: true, branches: [branch()] })
  })
})

describe('useBranchDiff', () => {
  it('reads the diff as SQL text', async () => {
    server.use(
      http.get(`${API}/v1/branches/featref/diff`, () =>
        HttpResponse.text('create table public.widgets (id bigint);', { headers: { 'content-type': 'text/plain' } }),
      ),
    )
    const { result } = renderHookWithClient(() => useBranchDiff('r1', 'featref'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBe('create table public.widgets (id bigint);')
  })
})
