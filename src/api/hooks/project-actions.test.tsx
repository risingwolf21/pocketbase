import { http, HttpResponse } from 'msw'
import { act, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { API, server } from '@/test/msw'
import { renderHookWithClient } from '@/test/utils'
import { saveToken } from '@/lib/settings'
import {
  queryKeys,
  useAvailableRegions,
  useCreateProject,
  useDeleteProject,
  useProject,
  useProjectAction,
  useProjects,
} from './projects'

beforeEach(() => saveToken('sbp_test'))

const project = (status: string) => ({
  id: 'r1',
  ref: 'r1',
  organization_id: 'acme',
  organization_slug: 'acme',
  name: 'api',
  region: 'eu-west-1',
  created_at: '2026-01-01T00:00:00Z',
  status,
  database: { host: 'db.r1.supabase.co', version: '17', postgres_engine: '17', release_channel: 'ga' },
})

describe('useProjectAction', () => {
  it.each(['pause', 'restore', 'restart'] as const)('%s posts to the project endpoint and refreshes the project', async (action) => {
    let called = false
    let status = 'ACTIVE_HEALTHY'
    server.use(
      http.get(`${API}/v1/projects/r1`, () => HttpResponse.json(project(status))),
      http.post(`${API}/v1/projects/r1/${action}`, () => {
        called = true
        status = 'PAUSING'
        return new HttpResponse(null, { status: 200 })
      }),
    )
    const { result } = renderHookWithClient(() => ({ project: useProject('r1'), action: useProjectAction('r1') }))
    await waitFor(() => expect(result.current.project.data?.status).toBe('ACTIVE_HEALTHY'))

    await act(() => result.current.action.mutateAsync(action))

    expect(called).toBe(true)
    await waitFor(() => expect(result.current.project.data?.status).toBe('PAUSING'))
  })
})

describe('useDeleteProject', () => {
  it('deletes the project and drops it from the cached list', async () => {
    let deleted = false
    server.use(
      http.delete(`${API}/v1/projects/r1`, () => {
        deleted = true
        return HttpResponse.json({ id: 1, ref: 'r1', name: 'api' })
      }),
      http.get(`${API}/v1/projects`, () => HttpResponse.json([])),
    )
    const { result, client } = renderHookWithClient(() => useDeleteProject())
    client.setQueryData(queryKeys.projects, [project('ACTIVE_HEALTHY')])

    await act(() => result.current.mutateAsync('r1'))

    expect(deleted).toBe(true)
    expect(client.getQueryData(queryKeys.projects)).toEqual([])
  })
})

describe('useCreateProject', () => {
  it('posts the new project and returns it', async () => {
    let body: unknown
    server.use(
      http.post(`${API}/v1/projects`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ ...project('COMING_UP'), ref: 'new1', name: 'shop' }, { status: 201 })
      }),
    )
    const { result } = renderHookWithClient(() => useCreateProject())
    const created = await act(() =>
      result.current.mutateAsync({
        organization_slug: 'acme',
        name: 'shop',
        db_pass: 'secret-pass',
        region_selection: { type: 'specific', code: 'eu-central-1' },
        desired_instance_size: 'micro',
      }),
    )
    expect(created.ref).toBe('new1')
    expect(body).toEqual({
      organization_slug: 'acme',
      name: 'shop',
      db_pass: 'secret-pass',
      region_selection: { type: 'specific', code: 'eu-central-1' },
      desired_instance_size: 'micro',
    })
  })
})

describe('useAvailableRegions', () => {
  it('asks for the regions of the chosen organisation', async () => {
    let slug: string | null = null
    server.use(
      http.get(`${API}/v1/projects/available-regions`, ({ request }) => {
        slug = new URL(request.url).searchParams.get('organization_slug')
        return HttpResponse.json({ recommendations: { smartGroup: { name: 'EMEA', code: 'emea', type: 'smartGroup' }, specific: [] }, all: { smartGroup: [], specific: [] } })
      }),
    )
    const { result } = renderHookWithClient(() => useAvailableRegions('acme'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(slug).toBe('acme')
  })
})

describe('project actions and the overview list', () => {
  it('refreshes the cached project list after an action, so the overview shows the new status', async () => {
    let listStatus = 'ACTIVE_HEALTHY'
    server.use(
      http.get(`${API}/v1/projects/r1`, () => HttpResponse.json(project(listStatus))),
      http.get(`${API}/v1/projects`, () => HttpResponse.json([project(listStatus)])),
      http.post(`${API}/v1/projects/r1/pause`, () => {
        listStatus = 'PAUSING'
        return new HttpResponse(null, { status: 200 })
      }),
    )
    const { result } = renderHookWithClient(() => ({
      list: useProjects(),
      action: useProjectAction('r1'),
    }))
    await waitFor(() => expect(result.current.list.data?.[0]?.status).toBe('ACTIVE_HEALTHY'))
    await act(() => result.current.action.mutateAsync('pause'))
    await waitFor(() => expect(result.current.list.data?.[0]?.status).toBe('PAUSING'))
  })
})
