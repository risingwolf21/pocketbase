import { http, HttpResponse } from 'msw'
import { act, waitFor } from '@testing-library/react'
import { dehydrate } from '@tanstack/react-query'
import { beforeEach, describe, expect, it } from 'vitest'
import { API, server } from '@/test/msw'
import { renderHookWithClient } from '@/test/utils'
import { dehydrateOptions } from '@/lib/query'
import { saveToken } from '@/lib/settings'
import { authKeys, isBanned, useAuthUsers, useBanUser, useDeleteUser, useInviteUser, type AuthUser } from './authUsers'

const AUTH = 'https://r1.supabase.co/auth/v1'

beforeEach(() => {
  saveToken('sbp_test')
  server.use(
    http.get(`${API}/v1/projects/r1/api-keys`, () => HttpResponse.json([{ name: 'default', type: 'secret', api_key: 'sb_secret_k' }])),
  )
})

const user: AuthUser = {
  id: 'u1',
  email: 'ada@example.com',
  created_at: '2026-01-01T00:00:00Z',
  last_sign_in_at: '2026-12-01T00:00:00Z',
  banned_until: null,
  app_metadata: { provider: 'email' },
  user_metadata: {},
}

describe('useAuthUsers', () => {
  it('pages through users with the project key and a server-side filter', async () => {
    let seen: URL | undefined
    let apikey: string | null = null
    server.use(
      http.get(`${AUTH}/admin/users`, ({ request }) => {
        seen = new URL(request.url)
        apikey = request.headers.get('apikey')
        return HttpResponse.json({ users: [user], aud: 'authenticated' })
      }),
    )
    const { result, client } = renderHookWithClient(() => useAuthUsers('r1', { page: 2, filter: 'ada' }))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(seen?.searchParams.get('page')).toBe('2')
    expect(seen?.searchParams.get('per_page')).toBe('50')
    expect(seen?.searchParams.get('filter')).toBe('ada')
    expect(apikey).toBe('sb_secret_k')
    expect(result.current.data).toEqual({ users: [user], hasMore: false })

    // Users are personal data read with the secret key: kept out of the saved cache.
    expect(dehydrate(client, dehydrateOptions).queries).toEqual([])
  })

  it('says there may be more when a page is full', async () => {
    server.use(
      http.get(`${AUTH}/admin/users`, () =>
        HttpResponse.json({ users: Array.from({ length: 50 }, (_, i) => ({ ...user, id: `u${i}` })) }),
      ),
    )
    const { result } = renderHookWithClient(() => useAuthUsers('r1', { page: 1 }))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.hasMore).toBe(true)
  })
})

describe('isBanned', () => {
  it('is true only while banned_until is in the future', () => {
    const now = Date.parse('2026-12-20T00:00:00Z')
    expect(isBanned({ ...user, banned_until: '2126-01-01T00:00:00Z' }, now)).toBe(true)
    expect(isBanned({ ...user, banned_until: '2026-01-01T00:00:00Z' }, now)).toBe(false)
    expect(isBanned({ ...user, banned_until: null }, now)).toBe(false)
  })
})

describe('auth user mutations', () => {
  it('invites by email', async () => {
    let body: unknown
    server.use(
      http.post(`${AUTH}/invite`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ ...user, id: 'u2', email: 'new@example.com' })
      }),
    )
    const { result } = renderHookWithClient(() => useInviteUser('r1'))
    await act(() => result.current.mutateAsync('new@example.com'))
    expect(body).toEqual({ email: 'new@example.com' })
  })

  it.each([
    [true, '876000h'],
    [false, 'none'],
  ])('bans (%s) with ban_duration %s and updates cached pages', async (ban, duration) => {
    let body: unknown
    const updated = { ...user, banned_until: ban ? '2126-01-01T00:00:00Z' : null }
    server.use(
      http.put(`${AUTH}/admin/users/u1`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(updated)
      }),
    )
    const { result, client } = renderHookWithClient(() => useBanUser('r1'))
    const key = authKeys.list('r1', { page: 1, filter: '' })
    client.setQueryData(key, { users: [user], hasMore: false })
    await act(() => result.current.mutateAsync({ id: 'u1', ban }))
    expect(body).toEqual({ ban_duration: duration })
    expect(client.getQueryData<{ users: AuthUser[] }>(key)?.users[0].banned_until).toBe(updated.banned_until)
  })

  it('deletes a user and drops them from cached pages', async () => {
    server.use(http.delete(`${AUTH}/admin/users/u1`, () => HttpResponse.json({})))
    const { result, client } = renderHookWithClient(() => useDeleteUser('r1'))
    const key = authKeys.list('r1', { page: 1, filter: '' })
    client.setQueryData(key, { users: [user], hasMore: false })
    await act(() => result.current.mutateAsync('u1'))
    expect(client.getQueryData<{ users: AuthUser[] }>(key)?.users).toEqual([])
  })
})
