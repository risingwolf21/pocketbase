import { http, HttpResponse } from 'msw'
import { act, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { API, server } from '@/test/msw'
import { renderHookWithClient } from '@/test/utils'
import { saveToken } from '@/lib/settings'
import {
  functionKeys,
  useDeleteFunction,
  useDeleteSecret,
  useDeployFunction,
  useFunctionBody,
  useFunctions,
  useSaveSecret,
  useSecrets,
  useSetVerifyJwt,
} from './functions'

beforeEach(() => saveToken('sbp_test'))

const fn = {
  id: 'f1',
  slug: 'hello',
  name: 'hello',
  status: 'ACTIVE',
  version: 3,
  created_at: 1_760_000_000_000,
  updated_at: 1_760_000_100_000,
  verify_jwt: true,
  entrypoint_path: 'file:///src/index.ts',
}

describe('useFunctions', () => {
  it('lists the project functions, newest change first', async () => {
    const older = { ...fn, id: 'f0', slug: 'old', name: 'old', updated_at: 1 }
    server.use(http.get(`${API}/v1/projects/r1/functions`, () => HttpResponse.json([older, fn])))
    const { result } = renderHookWithClient(() => useFunctions('r1'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.map((f) => f.slug)).toEqual(['hello', 'old'])
  })
})

describe('useFunctionBody', () => {
  it('asks for the source as multipart files and reads them', async () => {
    let accept: string | null = null
    server.use(
      http.get(`${API}/v1/projects/r1/functions/hello/body`, ({ request }) => {
        accept = request.headers.get('accept')
        return new HttpResponse('Deno.serve(() => new Response("hi"))', { headers: { 'content-type': 'text/plain' } })
      }),
    )
    const { result } = renderHookWithClient(() => useFunctionBody('r1', 'hello'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(accept).toBe('multipart/form-data')
    expect(result.current.data).toEqual({
      kind: 'files',
      entrypoint: null,
      files: [{ name: 'index.ts', text: 'Deno.serve(() => new Response("hi"))' }],
    })
  })

  it('surfaces API errors', async () => {
    server.use(
      http.get(`${API}/v1/projects/r1/functions/hello/body`, () =>
        HttpResponse.json({ message: 'Function not found' }, { status: 404 }),
      ),
    )
    const { result } = renderHookWithClient(() => useFunctionBody('r1', 'hello'))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.message).toBe('Function not found')
  })
})

describe('function mutations', () => {
  it('toggles JWT verification and updates the cached function', async () => {
    let body: unknown
    server.use(
      http.patch(`${API}/v1/projects/r1/functions/hello`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ ...fn, verify_jwt: false })
      }),
    )
    const { result, client } = renderHookWithClient(() => useSetVerifyJwt('r1', 'hello'))
    client.setQueryData(functionKeys.list('r1'), [fn])
    await act(() => result.current.mutateAsync(false))
    expect(body).toEqual({ verify_jwt: false })
    expect(client.getQueryData<(typeof fn)[]>(functionKeys.list('r1'))?.[0].verify_jwt).toBe(false)
  })

  it('deletes a function and drops it from the list', async () => {
    server.use(http.delete(`${API}/v1/projects/r1/functions/hello`, () => new HttpResponse(null, { status: 200 })))
    const { result, client } = renderHookWithClient(() => useDeleteFunction('r1'))
    client.setQueryData(functionKeys.list('r1'), [fn])
    await act(() => result.current.mutateAsync('hello'))
    expect(client.getQueryData(functionKeys.list('r1'))).toEqual([])
  })

  it('deploys a single file as multipart with the slug in the query', async () => {
    let seen: { slug: string | null; type: string | null } | undefined
    server.use(
      http.post(`${API}/v1/projects/r1/functions/deploy`, ({ request }) => {
        seen = { slug: new URL(request.url).searchParams.get('slug'), type: request.headers.get('content-type') }
        return HttpResponse.json({ ...fn, version: 4 }, { status: 201 })
      }),
    )
    const { result } = renderHookWithClient(() => useDeployFunction('r1'))
    const deployed = await act(() =>
      result.current.mutateAsync({ slug: 'hello', source: 'Deno.serve(() => new Response())', verifyJwt: true }),
    )
    expect(deployed.version).toBe(4)
    expect(seen?.slug).toBe('hello')
    expect(seen?.type).toMatch(/^multipart\/form-data; boundary=/)
  })
})

describe('secrets', () => {
  it('lists secret names without keeping their values', async () => {
    server.use(
      http.get(`${API}/v1/projects/r1/secrets`, () =>
        HttpResponse.json([
          { name: 'STRIPE_KEY', value: 'digest-abc', updated_at: '2026-12-01T00:00:00Z' },
          { name: 'OPENAI_KEY', value: 'digest-def' },
        ]),
      ),
    )
    const { result } = renderHookWithClient(() => useSecrets('r1'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([
      { name: 'OPENAI_KEY', updated_at: undefined },
      { name: 'STRIPE_KEY', updated_at: '2026-12-01T00:00:00Z' },
    ])
  })

  it('saves one secret and refetches the list', async () => {
    let body: unknown
    let listed = 0
    server.use(
      http.post(`${API}/v1/projects/r1/secrets`, async ({ request }) => {
        body = await request.json()
        return new HttpResponse(null, { status: 201 })
      }),
      http.get(`${API}/v1/projects/r1/secrets`, () => {
        listed++
        return HttpResponse.json([])
      }),
    )
    const { result } = renderHookWithClient(() => ({ save: useSaveSecret('r1'), list: useSecrets('r1') }))
    await waitFor(() => expect(listed).toBe(1))
    await act(() => result.current.save.mutateAsync({ name: 'API_KEY', value: 's3cret' }))
    expect(body).toEqual([{ name: 'API_KEY', value: 's3cret' }])
    await waitFor(() => expect(listed).toBe(2))
  })

  it('deletes a secret by name', async () => {
    let body: unknown
    server.use(
      http.delete(`${API}/v1/projects/r1/secrets`, async ({ request }) => {
        body = await request.json()
        return new HttpResponse(null, { status: 200 })
      }),
    )
    const { result, client } = renderHookWithClient(() => useDeleteSecret('r1'))
    client.setQueryData(functionKeys.secrets('r1'), [{ name: 'API_KEY' }, { name: 'OTHER' }])
    await act(() => result.current.mutateAsync('API_KEY'))
    expect(body).toEqual(['API_KEY'])
    expect(client.getQueryData(functionKeys.secrets('r1'))).toEqual([{ name: 'OTHER' }])
  })
})
