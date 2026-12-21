import { http, HttpResponse } from 'msw'
import { waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { API, server } from '@/test/msw'
import { renderHookWithClient } from '@/test/utils'
import { saveToken } from '@/lib/settings'
import { LIVE_INTERVAL_MS, useLogs } from './logs'

beforeEach(() => saveToken('sbp_test'))
afterEach(() => vi.useRealTimers())

/** Answer the logs endpoint; records the query string of every request. */
function logs(answer: () => Record<string, unknown>) {
  const sent: URLSearchParams[] = []
  server.use(
    http.get(`${API}/v1/projects/r1/analytics/endpoints/logs`, ({ request }) => {
      sent.push(new URL(request.url).searchParams)
      return HttpResponse.json(answer())
    }),
  )
  return sent
}

const row = {
  id: 'a1',
  timestamp: '2026-12-20T11:59:30.123456',
  event_message: 'GET /rest/v1/orders 500',
  severity_text: '',
  log_attributes: { 'request.method': 'GET', 'request.path': '/rest/v1/orders', 'response.status_code': '500' },
}

describe('useLogs', () => {
  it('queries one source over the chosen window and returns readable entries', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-12-20T12:00:00Z'), shouldAdvanceTime: true })
    const sent = logs(() => ({ result: [row] }))
    const { result } = renderHookWithClient(() =>
      useLogs('r1', { filter: { source: 'edge_logs', level: 'error' }, range: { preset: '1h' } }),
    )
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(sent[0].get('sql')).toContain("source = 'edge_logs'")
    expect(sent[0].get('sql')).toContain('>= 500')
    expect(sent[0].get('iso_timestamp_start')).toBe('2026-12-20T11:00:00.000Z')
    expect(sent[0].get('iso_timestamp_end')).toBe('2026-12-20T12:00:00.000Z')
    expect(result.current.data).toEqual([
      {
        id: 'a1',
        time: Date.parse('2026-12-20T11:59:30.123Z'),
        message: 'GET /rest/v1/orders 500',
        badge: '500',
        tone: 'error',
        row,
      },
    ])
  })

  it('fails with the message the logs service sends in the body', async () => {
    logs(() => ({ error: { code: 400, message: 'Syntax error near ilike', errors: [], status: 'INVALID' } }))
    const { result } = renderHookWithClient(() =>
      useLogs('r1', { filter: { source: 'postgres_logs' }, range: { preset: '15m' } }),
    )
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.message).toBe('Syntax error near ilike')
  })

  it('does not retry an error the logs service sends in the body, to save rate-limited requests', async () => {
    const sent = logs(() => ({ error: 'Syntax error near ilike' }))
    const { result } = renderHookWithClient(() =>
      useLogs('r1', { filter: { source: 'postgres_logs' }, range: { preset: '15m' } }),
    )
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(sent).toHaveLength(1)
  })

  it('retries a server failure once, not more', async () => {
    let calls = 0
    server.use(
      http.get(`${API}/v1/projects/r1/analytics/endpoints/logs`, () => {
        calls += 1
        return HttpResponse.json({ message: 'Bad gateway' }, { status: 502 })
      }),
    )
    const { result } = renderHookWithClient(() =>
      useLogs('r1', { filter: { source: 'postgres_logs' }, range: { preset: '15m' } }),
    )
    await waitFor(() => expect(result.current.isError).toBe(true), { timeout: 5000 })
    expect(calls).toBe(2)
  })

  it('refreshes on its own only while live', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const sent = logs(() => ({ result: [] }))
    const { result, rerender } = renderHookWithClient(
      ({ live }: { live: boolean }) =>
        useLogs('r1', { filter: { source: 'auth_logs' }, range: { preset: '15m' }, live }),
      { initialProps: { live: false } },
    )
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    await vi.advanceTimersByTimeAsync(LIVE_INTERVAL_MS * 2)
    expect(sent).toHaveLength(1)

    rerender({ live: true })
    await vi.advanceTimersByTimeAsync(LIVE_INTERVAL_MS)
    await waitFor(() => expect(sent).toHaveLength(2))
  })
})
