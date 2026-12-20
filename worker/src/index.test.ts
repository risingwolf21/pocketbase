// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import worker from './index'

const ORIGIN = 'https://risingwolf21.github.io'

afterEach(() => vi.unstubAllGlobals())

function stubUpstream(response = new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } })) {
  const upstream = vi.fn(async (_req: Request) => response)
  vi.stubGlobal('fetch', upstream)
  return upstream
}

describe('forwarder worker', () => {
  it('answers the CORS preflight for the Pages origin', async () => {
    const res = await worker.fetch(
      new Request('https://fwd.example.dev/v1/projects', {
        method: 'OPTIONS',
        headers: { Origin: ORIGIN, 'Access-Control-Request-Method': 'POST' },
      }),
    )
    expect(res.status).toBe(204)
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN)
    expect(res.headers.get('access-control-allow-headers')).toMatch(/authorization/i)
  })

  it('forwards /v1 calls to api.supabase.com and adds CORS headers', async () => {
    const upstream = stubUpstream()
    const res = await worker.fetch(
      new Request('https://fwd.example.dev/v1/projects?x=1', { headers: { Origin: ORIGIN, Authorization: 'Bearer t' } }),
    )
    const sent = upstream.mock.calls[0][0]
    expect(sent.url).toBe('https://api.supabase.com/v1/projects?x=1')
    expect(sent.headers.get('authorization')).toBe('Bearer t')
    expect(sent.headers.get('origin')).toBeNull()
    expect(res.status).toBe(200)
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN)
    expect(res.headers.get('access-control-expose-headers')).toMatch(/retry-after/i)
  })

  it('refuses other origins', async () => {
    const upstream = stubUpstream()
    const res = await worker.fetch(
      new Request('https://fwd.example.dev/v1/projects', { headers: { Origin: 'https://evil.example' } }),
    )
    expect(res.status).toBe(403)
    expect(upstream).not.toHaveBeenCalled()
  })

  it('refuses paths outside /v1', async () => {
    const upstream = stubUpstream()
    const res = await worker.fetch(new Request('https://fwd.example.dev/admin', { headers: { Origin: ORIGIN } }))
    expect(res.status).toBe(404)
    expect(upstream).not.toHaveBeenCalled()
  })
})
