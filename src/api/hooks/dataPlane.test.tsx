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
import { doNotPersist, useDataPlane } from './dataPlane'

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

describe('useDataPlane', () => {
  it('reveals the project keys and calls the project with its secret key', async () => {
    const seen = serveKeys()
    let apikey: string | null = null
    server.use(
      http.get('https://r1.supabase.co/auth/v1/admin/users', ({ request }) => {
        apikey = request.headers.get('apikey')
        return HttpResponse.json({ users: [] })
      }),
    )
    const { result } = renderHookWithClient(() => useDataPlane('r1'))
    await waitFor(() => expect(result.current.client).toBeDefined())
    expect(seen).toEqual(['?reveal=true'])
    await result.current.client!.request('/auth/v1/admin/users')
    expect(apikey).toBe(SECRET)
  })

  it('explains when the project has no key with full access', async () => {
    serveKeys([{ name: 'anon', type: 'legacy', api_key: 'eyJ.anon' }])
    const { result } = renderHookWithClient(() => useDataPlane('r1'))
    await waitFor(() => expect(result.current.error).toBeTruthy())
    expect(result.current.client).toBeUndefined()
    expect(result.current.error?.message).toMatch(/no secret or service_role key/i)
  })

  it('waits while disabled', () => {
    const { result } = renderHookWithClient(() => useDataPlane('r1', { enabled: false }))
    expect(result.current.client).toBeUndefined()
    expect(result.current.isPending).toBe(true)
  })
})

describe('keeping the project key in memory only', () => {
  it('leaves the key and data marked doNotPersist out of the persisted cache', async () => {
    serveKeys()
    const { client, wrapper } = withQueryClient()
    const { result } = renderHook(
      () => {
        const plane = useDataPlane('r1')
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
      expect(result.current.plane.client).toBeDefined()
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
