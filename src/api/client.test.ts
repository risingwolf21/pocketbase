import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { server } from '@/test/msw'
import { ApiError, createApi, unwrap } from './client'

describe('api client', () => {
  it('calls the configured base URL with the bearer token', async () => {
    let auth: string | null = null
    server.use(
      http.get('https://forwarder.example.dev/v1/organizations', ({ request }) => {
        auth = request.headers.get('authorization')
        return HttpResponse.json([{ id: 'x', slug: 'acme', name: 'Acme' }])
      }),
    )
    const api = createApi({ baseUrl: 'https://forwarder.example.dev/', token: 'sbp_abc' })
    const orgs = await unwrap(api.GET('/v1/organizations'))
    expect(orgs).toEqual([{ id: 'x', slug: 'acme', name: 'Acme' }])
    expect(auth).toBe('Bearer sbp_abc')
  })
})

describe('api error mapping', () => {
  const api = () => createApi({ baseUrl: 'https://api.supabase.com', token: 't' })

  async function errorFrom(p: Promise<unknown>): Promise<ApiError> {
    try {
      await p
    } catch (e) {
      if (e instanceof ApiError) return e
      throw e
    }
    throw new Error('expected an ApiError')
  }

  it('maps 401 to an unauthorized error', async () => {
    server.use(http.get('https://api.supabase.com/v1/organizations', () => new HttpResponse(null, { status: 401 })))
    const err = await errorFrom(unwrap(api().GET('/v1/organizations')))
    expect(err.kind).toBe('unauthorized')
    expect(err.status).toBe(401)
  })

  it('maps 429 to a rate-limited error with the retry time from Retry-After', async () => {
    server.use(
      http.get('https://api.supabase.com/v1/organizations', () =>
        new HttpResponse(null, { status: 429, headers: { 'Retry-After': '42' } }),
      ),
    )
    const err = await errorFrom(unwrap(api().GET('/v1/organizations')))
    expect(err.kind).toBe('rate_limited')
    expect(err.retryAfterSeconds).toBe(42)
    expect(err.message).toBe('Too many requests. Try again in 42 seconds.')
  })

  it('reads a Retry-After given as an HTTP date', async () => {
    const at = new Date(Date.now() + 90_000).toUTCString()
    server.use(
      http.get('https://api.supabase.com/v1/organizations', () =>
        new HttpResponse(null, { status: 429, headers: { 'Retry-After': at } }),
      ),
    )
    const err = await errorFrom(unwrap(api().GET('/v1/organizations')))
    expect(err.retryAfterSeconds).toBeGreaterThanOrEqual(88)
    expect(err.retryAfterSeconds).toBeLessThanOrEqual(90)
  })

  it('maps other failures to an http error carrying the API message', async () => {
    server.use(
      http.post('https://api.supabase.com/v1/projects/abc/pause', () =>
        HttpResponse.json({ message: 'Project is already paused' }, { status: 400 }),
      ),
    )
    const err = await errorFrom(unwrap(api().POST('/v1/projects/{ref}/pause', { params: { path: { ref: 'abc' } } })))
    expect(err.kind).toBe('http')
    expect(err.status).toBe(400)
    expect(err.message).toBe('Project is already paused')
  })

  it('falls back to the status code when the API gives no message', async () => {
    server.use(http.get('https://api.supabase.com/v1/organizations', () => new HttpResponse(null, { status: 503 })))
    const err = await errorFrom(unwrap(api().GET('/v1/organizations')))
    expect(err.message).toBe('Request failed (503).')
  })

  it('maps a network failure while offline to an offline error', async () => {
    server.use(http.get('https://api.supabase.com/v1/organizations', () => HttpResponse.error()))
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const err = await errorFrom(unwrap(api().GET('/v1/organizations')))
    onLine.mockRestore()
    expect(err.kind).toBe('offline')
  })

  it('maps a network failure while online to a network error that hints at CORS', async () => {
    server.use(http.get('https://api.supabase.com/v1/organizations', () => HttpResponse.error()))
    const err = await errorFrom(unwrap(api().GET('/v1/organizations')))
    expect(err.kind).toBe('network')
    expect(err.message).toMatch(/API base URL/)
  })
})
