import { http, HttpResponse } from 'msw'
import { act, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { API, server } from '@/test/msw'
import { renderHookWithClient } from '@/test/utils'
import { saveToken } from '@/lib/settings'
import { useRunQuery, useSnippet, useSnippets } from './database'

beforeEach(() => saveToken('sbp_test'))

describe('useRunQuery', () => {
  it('posts the SQL to the project and returns rows, columns in result order, and timing', async () => {
    let body: unknown
    server.use(
      http.post(`${API}/v1/projects/r1/database/query`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json([
          { id: 1, email: 'a@example.com' },
          { id: 2, email: null },
        ], { status: 201 })
      }),
    )
    const { result } = renderHookWithClient(() => useRunQuery('r1'))
    act(() => result.current.mutate({ sql: 'select id, email from users', readOnly: false }))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    expect(body).toMatchObject({ query: 'select id, email from users' })
    expect(result.current.data?.columns).toEqual(['id', 'email'])
    expect(result.current.data?.rows).toHaveLength(2)
    expect(result.current.data?.ms).toBeGreaterThanOrEqual(0)
  })
})

describe('useRunQuery read-only and errors', () => {
  it('uses the read-only endpoint when asked', async () => {
    let hit = false
    server.use(
      http.post(`${API}/v1/projects/r1/database/query/read-only`, () => {
        hit = true
        return HttpResponse.json([{ n: 1 }], { status: 201 })
      }),
    )
    const { result } = renderHookWithClient(() => useRunQuery('r1'))
    act(() => result.current.mutate({ sql: 'select 1 as n', readOnly: true }))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(hit).toBe(true)
  })

  it('reports the Postgres error message', async () => {
    const message = 'Failed to run sql query: ERROR:  42P01: relation "nope" does not exist\nLINE 1: select * from nope\n                      ^'
    server.use(
      http.post(`${API}/v1/projects/r1/database/query`, () => HttpResponse.json({ message }, { status: 400 })),
    )
    const { result } = renderHookWithClient(() => useRunQuery('r1'))
    act(() => result.current.mutate({ sql: 'select * from nope', readOnly: false }))
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error?.message).toBe(message)
  })

  it('returns no columns for a statement without rows', async () => {
    server.use(http.post(`${API}/v1/projects/r1/database/query`, () => HttpResponse.json([], { status: 201 })))
    const { result } = renderHookWithClient(() => useRunQuery('r1'))
    act(() => result.current.mutate({ sql: 'create table t (id int)', readOnly: false }))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toMatchObject({ rows: [], columns: [] })
  })
})

const snippet = (id: string, name: string) => ({
  id,
  name,
  inserted_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-02-01T00:00:00Z',
  type: 'sql',
  visibility: 'user',
  description: null,
  project: { id: 1, name: 'billing-prod' },
  owner: { id: 1, username: 'me' },
  updated_by: { id: 1, username: 'me' },
  favorite: false,
})

describe('useSnippets', () => {
  it('lists the snippets saved for this project in the dashboard', async () => {
    let projectRef: string | null = null
    server.use(
      http.get(`${API}/v1/snippets`, ({ request }) => {
        projectRef = new URL(request.url).searchParams.get('project_ref')
        return HttpResponse.json({ data: [snippet('s1', 'Daily signups')] })
      }),
    )
    const { result } = renderHookWithClient(() => useSnippets('r1'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(projectRef).toBe('r1')
    expect(result.current.data?.map((s) => s.name)).toEqual(['Daily signups'])
  })
})

describe('useSnippet', () => {
  it('loads a snippet with its SQL', async () => {
    server.use(
      http.get(`${API}/v1/snippets/s1`, () =>
        HttpResponse.json({ ...snippet('s1', 'Daily signups'), content: { sql: 'select count(*) from users' } }),
      ),
    )
    const { result } = renderHookWithClient(() => useSnippet('s1'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.content.sql).toBe('select count(*) from users')
  })
})
