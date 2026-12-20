import { http, HttpResponse } from 'msw'
import { act, waitFor } from '@testing-library/react'
import { dehydrate } from '@tanstack/react-query'
import { beforeEach, describe, expect, it } from 'vitest'
import { API, server } from '@/test/msw'
import { renderHookWithClient } from '@/test/utils'
import { dehydrateOptions } from '@/lib/query'
import { saveToken } from '@/lib/settings'
import { storageKeys, useBuckets, useDeleteObject, useDownloadObject, useObjects, useUploadObject } from './storage'

const STORAGE = 'https://r1.supabase.co/storage/v1'

beforeEach(() => {
  saveToken('sbp_test')
  server.use(
    http.get(`${API}/v1/projects/r1/api-keys`, () => HttpResponse.json([{ name: 'default', type: 'secret', api_key: 'sb_secret_k' }])),
  )
})

describe('useBuckets', () => {
  it('lists buckets from the Management API', async () => {
    const bucket = { id: 'avatars', name: 'avatars', owner: '', public: true, created_at: '', updated_at: '' }
    server.use(http.get(`${API}/v1/projects/r1/storage/buckets`, () => HttpResponse.json([bucket])))
    const { result } = renderHookWithClient(() => useBuckets('r1'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([bucket])
  })
})

describe('useObjects', () => {
  it('lists one folder level, folders first, and may be saved for offline reading', async () => {
    let body: unknown
    server.use(
      http.post(`${STORAGE}/object/list/avatars`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json([
          { name: 'b.png', id: 'o2', updated_at: '2026-12-01T00:00:00Z', metadata: { size: 2048, mimetype: 'image/png' } },
          { name: '.emptyFolderPlaceholder', id: 'o3', metadata: { size: 0 } },
          { name: 'thumbs', id: null, metadata: null },
          { name: 'a.txt', id: 'o1', updated_at: '2026-11-01T00:00:00Z', metadata: { size: 5, mimetype: 'text/plain' } },
        ])
      }),
    )
    const { result, client } = renderHookWithClient(() => useObjects('r1', 'avatars', 'users/'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(body).toEqual({ prefix: 'users/', limit: 1000, offset: 0, sortBy: { column: 'name', order: 'asc' } })
    expect(result.current.data).toEqual([
      { kind: 'folder', name: 'thumbs', path: 'users/thumbs/' },
      { kind: 'file', name: 'a.txt', path: 'users/a.txt', size: 5, mimetype: 'text/plain', updatedAt: '2026-11-01T00:00:00Z' },
      { kind: 'file', name: 'b.png', path: 'users/b.png', size: 2048, mimetype: 'image/png', updatedAt: '2026-12-01T00:00:00Z' },
    ])
    const persisted = dehydrate(client, dehydrateOptions).queries.map((q) => q.queryKey)
    expect(persisted).toEqual([storageKeys.objects('r1', 'avatars', 'users/')])
  })
})

describe('object mutations', () => {
  it('uploads a file to its path without overwriting', async () => {
    let seen: { url: string; type: string | null; upsert: string | null; text: string } | undefined
    server.use(
      http.post(`${STORAGE}/object/avatars/*`, async ({ request }) => {
        seen = {
          url: request.url,
          type: request.headers.get('content-type'),
          upsert: request.headers.get('x-upsert'),
          text: await request.text(),
        }
        return HttpResponse.json({ Key: 'avatars/users/my photo.txt' })
      }),
    )
    const { result } = renderHookWithClient(() => useUploadObject('r1', 'avatars'))
    await act(() => result.current.mutateAsync({ prefix: 'users/', file: new File(['hello'], 'my photo.txt', { type: 'text/plain' }) }))
    expect(seen).toEqual({
      url: `${STORAGE}/object/avatars/users/my%20photo.txt`,
      type: 'text/plain',
      upsert: 'false',
      text: 'hello',
    })
  })

  it('downloads an object as a blob', async () => {
    server.use(http.get(`${STORAGE}/object/avatars/users/a.txt`, () => new HttpResponse('hello', { headers: { 'content-type': 'text/plain' } })))
    const { result } = renderHookWithClient(() => useDownloadObject('r1', 'avatars'))
    const blob = await act(() => result.current.mutateAsync('users/a.txt'))
    expect(await blob.text()).toBe('hello')
  })

  it('deletes an object and drops it from the cached folder', async () => {
    let body: unknown
    server.use(
      http.delete(`${STORAGE}/object/avatars`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json([{ name: 'users/a.txt' }])
      }),
    )
    const { result, client } = renderHookWithClient(() => useDeleteObject('r1', 'avatars'))
    const key = storageKeys.objects('r1', 'avatars', 'users/')
    client.setQueryData(key, [{ kind: 'file', name: 'a.txt', path: 'users/a.txt' }])
    await act(() => result.current.mutateAsync('users/a.txt'))
    expect(body).toEqual({ prefixes: ['users/a.txt'] })
    expect(client.getQueryData(key)).toEqual([])
  })

  it.each([
    ['a dot-dot folder', 'users/../'],
    ['an empty folder name', 'users//'],
  ])('refuses to upload into a path with %s, which would address another URL', async (_case, prefix) => {
    let called = false
    server.use(
      http.all(`${STORAGE}/*`, () => {
        called = true
        return HttpResponse.json({})
      }),
    )
    const { result } = renderHookWithClient(() => useUploadObject('r1', 'avatars'))
    await expect(act(() => result.current.mutateAsync({ prefix, file: new File(['x'], 'a.txt') }))).rejects.toThrow(/not a valid path/)
    expect(called).toBe(false)
  })

  it('refuses a bucket named ..', async () => {
    const { result } = renderHookWithClient(() => useDownloadObject('r1', '..'))
    await expect(act(() => result.current.mutateAsync('a.txt'))).rejects.toThrow(/not a valid path/)
  })

  it.each(['', 'users/'])('never sends a delete for a folder or empty path (%j)', async (path) => {
    let called = false
    server.use(
      http.delete(`${STORAGE}/object/avatars`, () => {
        called = true
        return HttpResponse.json([])
      }),
    )
    const { result } = renderHookWithClient(() => useDeleteObject('r1', 'avatars'))
    await expect(act(() => result.current.mutateAsync(path))).rejects.toThrow(/single file/)
    expect(called).toBe(false)
  })
})
