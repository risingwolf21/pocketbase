import { http, HttpResponse } from 'msw'
import { waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { API, server } from '@/test/msw'
import { renderHookWithClient } from '@/test/utils'
import { getSettings, saveToken } from '@/lib/settings'
import { useOverview, useProjectHealth } from './projects'

const project = (ref: string, org: string, name = ref) => ({
  id: ref,
  ref,
  organization_id: org,
  organization_slug: org,
  name,
  region: 'eu-west-1',
  created_at: '2026-01-01T00:00:00Z',
  status: 'ACTIVE_HEALTHY',
  database: { host: `db.${ref}.supabase.co`, version: '17', postgres_engine: '17', release_channel: 'ga' },
})

beforeEach(() => saveToken('sbp_test'))

describe('useOverview', () => {
  it('groups projects under their organisations, sorted by name', async () => {
    server.use(
      http.get(`${API}/v1/organizations`, () =>
        HttpResponse.json([
          { id: 'b', slug: 'beta', name: 'Beta Labs' },
          { id: 'a', slug: 'acme', name: 'Acme' },
        ]),
      ),
      http.get(`${API}/v1/projects`, () =>
        HttpResponse.json([project('r2', 'acme', 'web'), project('r1', 'acme', 'api'), project('r3', 'beta', 'site')]),
      ),
    )
    const { result } = renderHookWithClient(() => useOverview())
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.groups.map((g) => [g.org.name, g.projects.map((p) => p.name)])).toEqual([
      ['Acme', ['api', 'web']],
      ['Beta Labs', ['site']],
    ])
  })
})

describe('unauthorized responses', () => {
  it('forget the saved token so the app returns to setup', async () => {
    server.use(
      http.get(`${API}/v1/organizations`, () => new HttpResponse(null, { status: 401 })),
      http.get(`${API}/v1/projects`, () => new HttpResponse(null, { status: 401 })),
    )
    const { result } = renderHookWithClient(() => useOverview())
    await waitFor(() => expect(result.current.error).toBeTruthy())
    expect(getSettings().token).toBeNull()
  })
})

describe('useProjectHealth', () => {
  it('asks for the core services and reports healthy when all are healthy', async () => {
    let services: string | null = null
    server.use(
      http.get(`${API}/v1/projects/r1/health`, ({ request }) => {
        services = new URL(request.url).searchParams.get('services')
        return HttpResponse.json([
          { name: 'db', healthy: true, status: 'ACTIVE_HEALTHY' },
          { name: 'auth', healthy: true, status: 'ACTIVE_HEALTHY' },
        ])
      }),
    )
    const { result } = renderHookWithClient(() => useProjectHealth('r1'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(services).toBe('db,auth,rest,realtime,storage')
    expect(result.current.data?.overall).toBe('healthy')
  })

  it('reports unhealthy services by name', async () => {
    server.use(
      http.get(`${API}/v1/projects/r1/health`, () =>
        HttpResponse.json([
          { name: 'db', healthy: true, status: 'ACTIVE_HEALTHY' },
          { name: 'storage', healthy: false, status: 'UNHEALTHY', error: 'timeout' },
          { name: 'auth', healthy: false, status: 'COMING_UP' },
        ]),
      ),
    )
    const { result } = renderHookWithClient(() => useProjectHealth('r1'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.overall).toBe('unhealthy')
    expect(result.current.data?.unhealthy).toEqual(['storage'])
  })

  it('does not ask for health when disabled (e.g. paused projects)', async () => {
    const { result } = renderHookWithClient(() => useProjectHealth('r1', { enabled: false }))
    expect(result.current.fetchStatus).toBe('idle')
  })
})
