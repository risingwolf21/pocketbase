import { http, HttpResponse } from 'msw'
import { waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { API, server } from '@/test/msw'
import { renderHookWithClient } from '@/test/utils'
import { saveToken } from '@/lib/settings'
import { useApiCounts, useApiRequestsCount, useDisk, useDiskUtil } from './usage'

beforeEach(() => saveToken('sbp_test'))

describe('useApiCounts', () => {
  it('asks for the chosen interval and shapes the rows into a series', async () => {
    let interval: string | null = null
    server.use(
      http.get(`${API}/v1/projects/r1/analytics/endpoints/usage.api-counts`, ({ request }) => {
        interval = new URL(request.url).searchParams.get('interval')
        return HttpResponse.json({
          result: [
            {
              timestamp: '2026-12-20T09:00:00Z',
              total_rest_requests: 3,
              total_auth_requests: 1,
              total_storage_requests: 0,
              total_realtime_requests: 0,
            },
          ],
        })
      }),
    )
    const { result } = renderHookWithClient(() => useApiCounts('r1', '7day'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(interval).toBe('7day')
    expect(result.current.data).toEqual([
      { time: Date.UTC(2026, 11, 20, 9), rest: 3, auth: 1, storage: 0, realtime: 0, total: 4 },
    ])
  })

  it('treats an error inside a 200 response as a failure', async () => {
    server.use(
      http.get(`${API}/v1/projects/r1/analytics/endpoints/usage.api-counts`, () =>
        HttpResponse.json({ error: { code: 400, errors: [], message: 'Query failed', status: 'INVALID' } }),
      ),
    )
    const { result } = renderHookWithClient(() => useApiCounts('r1', '1day'))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.message).toBe('Query failed')
  })
})

describe('useApiRequestsCount', () => {
  it('returns the single count', async () => {
    server.use(
      http.get(`${API}/v1/projects/r1/analytics/endpoints/usage.api-requests-count`, () =>
        HttpResponse.json({ result: [{ count: 1284 }] }),
      ),
    )
    const { result } = renderHookWithClient(() => useApiRequestsCount('r1'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBe(1284)
  })

  it('surfaces a string error from a 200 response', async () => {
    server.use(
      http.get(`${API}/v1/projects/r1/analytics/endpoints/usage.api-requests-count`, () =>
        HttpResponse.json({ error: 'Logflare unavailable' }),
      ),
    )
    const { result } = renderHookWithClient(() => useApiRequestsCount('r1'))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.message).toBe('Logflare unavailable')
  })
})

describe('disk', () => {
  it('reads the disk utilisation and the provisioned disk', async () => {
    server.use(
      http.get(`${API}/v1/projects/r1/config/disk/util`, () =>
        HttpResponse.json({
          timestamp: '2026-12-20T09:00:00Z',
          metrics: { fs_size_bytes: 8, fs_used_bytes: 2, fs_avail_bytes: 6 },
        }),
      ),
      http.get(`${API}/v1/projects/r1/config/disk`, () =>
        HttpResponse.json({ attributes: { type: 'gp3', size_gb: 8, iops: 3000, throughput_mibps: 125 } }),
      ),
    )
    const { result } = renderHookWithClient(() => ({ util: useDiskUtil('r1'), disk: useDisk('r1') }))
    await waitFor(() => expect(result.current.util.isSuccess && result.current.disk.isSuccess).toBe(true))
    expect(result.current.util.data?.metrics.fs_used_bytes).toBe(2)
    expect(result.current.disk.data?.attributes.size_gb).toBe(8)
  })
})
