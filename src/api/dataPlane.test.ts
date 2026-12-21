import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { server } from '@/test/msw'
import { ApiError } from './client'
import { createDataPlane, pathSegments, pickServiceKey, projectUrl } from './dataPlane'

const URL = 'https://r1.supabase.co'

async function errorFrom(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p
  } catch (e) {
    if (e instanceof ApiError) return e
    throw e
  }
  throw new Error('expected an ApiError')
}

describe('projectUrl', () => {
  it('is the project subdomain on supabase.co', () => {
    expect(projectUrl('abcdefghijklmnopqrst')).toBe('https://abcdefghijklmnopqrst.supabase.co')
  })
})

describe('pathSegments', () => {
  it('encodes each segment and keeps the slashes between them', () => {
    expect(pathSegments('my bucket', 'a?b', '#c%2e%2e')).toBe('my%20bucket/a%3Fb/%23c%252e%252e')
  })

  it.each([[['b', '..']], [['.', 'x']], [['b', '', 'x']]])('refuses dot and empty segments: %j', (segments) => {
    expect(() => pathSegments(...segments)).toThrow(/not a valid path/)
  })
})

describe('pickServiceKey', () => {
  const anon = { name: 'anon', type: 'legacy' as const, api_key: 'eyJ.anon' }
  const legacy = { name: 'service_role', type: 'legacy' as const, api_key: 'eyJ.service' }
  const publishable = { name: 'default', type: 'publishable' as const, api_key: 'sb_publishable_x' }
  const secret = { name: 'default', type: 'secret' as const, api_key: 'sb_secret_full' }

  it('prefers a new secret key', () => {
    expect(pickServiceKey([anon, legacy, publishable, secret])).toEqual({ key: 'sb_secret_full', kind: 'secret' })
  })

  it('falls back to the legacy service_role key', () => {
    expect(pickServiceKey([anon, legacy, publishable])).toEqual({ key: 'eyJ.service', kind: 'service_role' })
  })

  it('ignores keys whose value was not revealed', () => {
    expect(pickServiceKey([{ ...secret, api_key: null }, legacy])).toEqual({ key: 'eyJ.service', kind: 'service_role' })
  })

  it('returns null when there is no usable key', () => {
    expect(pickServiceKey([anon, publishable])).toBeNull()
  })
})

describe('data-plane client', () => {
  it('sends a secret key only as apikey, since it is not a JWT', async () => {
    let headers: Headers | undefined
    server.use(
      http.get(`${URL}/auth/v1/admin/users`, ({ request }) => {
        headers = request.headers
        return HttpResponse.json({ users: [] })
      }),
    )
    const client = createDataPlane('r1', { key: 'sb_secret_x', kind: 'secret' })
    await expect(client.request('/auth/v1/admin/users')).resolves.toEqual({ users: [] })
    expect(headers?.get('apikey')).toBe('sb_secret_x')
    expect(headers?.get('authorization')).toBeNull()
  })

  it('sends a legacy service_role key as apikey and bearer token', async () => {
    let headers: Headers | undefined
    server.use(
      http.get(`${URL}/auth/v1/admin/users`, ({ request }) => {
        headers = request.headers
        return HttpResponse.json({ users: [] })
      }),
    )
    const client = createDataPlane('r1', { key: 'eyJ.service', kind: 'service_role' })
    await client.request('/auth/v1/admin/users')
    expect(headers?.get('apikey')).toBe('eyJ.service')
    expect(headers?.get('authorization')).toBe('Bearer eyJ.service')
  })

  it('adds query parameters and sends JSON bodies', async () => {
    let seen: { url: string; body: unknown; type: string | null } | undefined
    server.use(
      http.post(`${URL}/storage/v1/object/list/avatars`, async ({ request }) => {
        seen = { url: request.url, body: await request.json(), type: request.headers.get('content-type') }
        return HttpResponse.json([])
      }),
    )
    const client = createDataPlane('r1', { key: 'k', kind: 'secret' })
    await client.request('/storage/v1/object/list/avatars', {
      method: 'POST',
      query: { a: '1', skip: undefined },
      json: { prefix: '' },
    })
    expect(seen?.url).toBe(`${URL}/storage/v1/object/list/avatars?a=1`)
    expect(seen?.body).toEqual({ prefix: '' })
    expect(seen?.type).toBe('application/json')
  })

  it('returns blobs and treats empty bodies as undefined', async () => {
    server.use(
      http.get(`${URL}/storage/v1/object/b/a.txt`, () => new HttpResponse('hello', { headers: { 'content-type': 'text/plain' } })),
      http.delete(`${URL}/auth/v1/admin/users/u1`, () => new HttpResponse(null, { status: 200 })),
    )
    const client = createDataPlane('r1', { key: 'k', kind: 'secret' })
    const blob = await client.request<Blob>('/storage/v1/object/b/a.txt', { parseAs: 'blob' })
    expect(await blob.text()).toBe('hello')
    await expect(client.request('/auth/v1/admin/users/u1', { method: 'DELETE' })).resolves.toBeUndefined()
  })

  it.each([
    ['msg', { code: 422, msg: 'Email address is invalid' }],
    ['message', { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' }],
    ['error_description', { error: 'invalid_grant', error_description: 'User not found' }],
  ])('maps a failure to an http error carrying the %s field', async (_field, body) => {
    server.use(http.post(`${URL}/auth/v1/invite`, () => HttpResponse.json(body, { status: 400 })))
    const client = createDataPlane('r1', { key: 'k', kind: 'secret' })
    const err = await errorFrom(client.request('/auth/v1/invite', { method: 'POST', json: { email: 'x' } }))
    expect(err.kind).toBe('http')
    expect(err.status).toBe(400)
    expect(err.message).toBe(Object.values(body).find((v) => typeof v === 'string' && v.includes(' ')))
  })

  it('never reports a rejected project key as an unauthorized access token', async () => {
    // An "unauthorized" ApiError makes Supadeck forget the saved access token. The project's own API
    // rejecting its key says nothing about that token.
    server.use(http.get(`${URL}/auth/v1/admin/users`, () => HttpResponse.json({ msg: 'Invalid API key' }, { status: 401 })))
    const client = createDataPlane('r1', { key: 'k', kind: 'secret' })
    const err = await errorFrom(client.request('/auth/v1/admin/users'))
    expect(err.kind).toBe('http')
    expect(err.status).toBe(401)
    expect(err.message).toMatch(/rejected its service key/)
  })

  it('maps 429 to a rate-limited error', async () => {
    server.use(
      http.get(`${URL}/auth/v1/admin/users`, () => new HttpResponse(null, { status: 429, headers: { 'Retry-After': '5' } })),
    )
    const client = createDataPlane('r1', { key: 'k', kind: 'secret' })
    const err = await errorFrom(client.request('/auth/v1/admin/users'))
    expect(err.kind).toBe('rate_limited')
    expect(err.retryAfterSeconds).toBe(5)
  })

  it('names the project URL when it cannot be reached', async () => {
    server.use(http.get(`${URL}/auth/v1/admin/users`, () => HttpResponse.error()))
    const client = createDataPlane('r1', { key: 'k', kind: 'secret' })
    const err = await errorFrom(client.request('/auth/v1/admin/users'))
    expect(err.kind).toBe('network')
    expect(err.message).toContain(URL)
  })

  it('reports offline when the browser has no network', async () => {
    server.use(http.get(`${URL}/auth/v1/admin/users`, () => HttpResponse.error()))
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const client = createDataPlane('r1', { key: 'k', kind: 'secret' })
    const err = await errorFrom(client.request('/auth/v1/admin/users'))
    onLine.mockRestore()
    expect(err.kind).toBe('offline')
  })
})
