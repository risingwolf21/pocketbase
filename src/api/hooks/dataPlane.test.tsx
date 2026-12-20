import { http, HttpResponse } from 'msw'
import { dehydrate, useQuery } from '@tanstack/react-query'
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import { persistQueryClientSave } from '@tanstack/react-query-persist-client'
import { renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { API, server } from '@/test/msw'
import { renderHookWithClient, withQueryClient } from '@/test/utils'
import { dehydrateOptions } from '@/lib/query'
import { saveToken } from '@/lib/settings'
import { doNotPersist, useGetDataPlane } from './dataPlane'

beforeEach(() => saveToken('sbp_test'))

const SECRET = 'sb_secret_supersecretvalue'

function serveKeys(keys: unknown[] = [{ name: 'default', type: 'secret', api_key: SECRET }]) {
  const seen: string[] = []
  server.use(
    http.get(`${API}/v1/projects/r1/api-keys`, ({ request }) => {
      seen.push(new URL(request.url).search)
      return HttpResponse.json(keys)
    }),
  )
  return seen
}

describe('useGetDataPlane', () => {
  it('reveals the project keys once and calls the project with its secret key', async () => {
    const seen = serveKeys()
    let apikey: string | null = null
    server.use(
      http.get('https://r1.supabase.co/auth/v1/admin/users', ({ request }) => {
        apikey = request.headers.get('apikey')
        return HttpResponse.json({ users: [] })
      }),
    )
    const { result } = renderHookWithClient(() => useGetDataPlane('r1'))
    const client = await result.current()
    await client.request('/auth/v1/admin/users')
    await result.current()
    expect(seen).toEqual(['?reveal=true'])
    expect(apikey).toBe(SECRET)
  })

  it('forgets a key the project rejects, so the next try fetches it again', async () => {
    const seen = serveKeys()
    server.use(
      http.get('https://r1.supabase.co/auth/v1/admin/users', () => HttpResponse.json({ msg: 'Invalid API key' }, { status: 401 })),
    )
    const { result } = renderHookWithClient(() => useGetDataPlane('r1'))
    await expect((await result.current()).request('/auth/v1/admin/users')).rejects.toThrow(/rejected its service key/)
    await result.current()
    expect(seen).toHaveLength(2)
  })

  it('explains when the project has no key with full access', async () => {
    serveKeys([{ name: 'anon', type: 'legacy', api_key: 'eyJ.anon' }])
    const { result } = renderHookWithClient(() => useGetDataPlane('r1'))
    await expect(result.current()).rejects.toThrow(/no secret or service_role key/i)
  })
})

describe('keeping the project key in memory only', () => {
  it('leaves the key and data marked doNotPersist out of the persisted cache', async () => {
    serveKeys()
    const { client, wrapper } = withQueryClient()
    const { result } = renderHook(
      () => {
        const getPlane = useGetDataPlane('r1')
        const plane = useQuery({ queryKey: ['test-plane'], queryFn: async () => Boolean(await getPlane()), meta: doNotPersist })
        const users = useQuery({
          queryKey: ['projects', 'r1', 'auth', 'users'],
          queryFn: () => ({ users: [{ email: 'private@example.com' }] }),
          meta: doNotPersist,
        })
        const buckets = useQuery({ queryKey: ['projects', 'r1', 'buckets'], queryFn: () => [{ name: 'avatars' }] })
        return { plane, users, buckets }
      },
      { wrapper },
    )
    await waitFor(() => {
      expect(result.current.plane.data).toBe(true)
      expect(result.current.users.isSuccess).toBe(true)
      expect(result.current.buckets.isSuccess).toBe(true)
    })

    const keys = dehydrate(client, dehydrateOptions).queries.map((q) => q.queryKey)
    expect(keys).toEqual([['projects', 'r1', 'buckets']])

    // And end to end through the same persister setup the app uses.
    const persister = createSyncStoragePersister({ storage: localStorage, key: 'supadeck.cache', throttleTime: 0 })
    await persistQueryClientSave({ queryClient: client, persister, dehydrateOptions })
    await waitFor(() => expect(localStorage.getItem('supadeck.cache')).toContain('avatars'))
    const everything = Object.keys(localStorage)
      .map((k) => localStorage.getItem(k))
      .join('\n')
    expect(everything).not.toContain(SECRET)
    expect(everything).not.toContain('private@example.com')
  })
})
