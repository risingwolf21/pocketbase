import { http, HttpResponse } from 'msw'
import { act, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { API, server } from '@/test/msw'
import { renderHookWithClient } from '@/test/utils'
import { saveToken } from '@/lib/settings'
import { useColumns, useRows, useRowChange, useSchemas, useTables } from './tables'

beforeEach(() => saveToken('sbp_test'))

/** Answer database/query with a handler per request; records every SQL statement sent. */
function database(answer: (sql: string) => unknown[]) {
  const sent: string[] = []
  server.use(
    http.post(`${API}/v1/projects/r1/database/query`, async ({ request }) => {
      const { query } = (await request.json()) as { query: string }
      sent.push(query)
      return HttpResponse.json(answer(query), { status: 201 })
    }),
  )
  return sent
}

describe('useSchemas', () => {
  it('lists schemas and marks the system ones', async () => {
    database(() => [{ name: 'auth' }, { name: 'billing' }, { name: 'public' }])
    const { result } = renderHookWithClient(() => useSchemas('r1'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([
      { name: 'auth', system: true },
      { name: 'billing', system: false },
      { name: 'public', system: false },
    ])
  })
})

describe('useTables', () => {
  it('lists tables with their row estimate, unknown when Postgres has none', async () => {
    const sent = database(() => [
      { name: 'orders', kind: 'r', estimate: '1200' },
      { name: 'fresh', kind: 'r', estimate: -1 },
      { name: 'active_users', kind: 'v', estimate: 0 },
    ])
    const { result } = renderHookWithClient(() => useTables('r1', 'public'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(sent[0]).toContain(`n.nspname = 'public'`)
    expect(result.current.data).toEqual([
      { name: 'orders', kind: 'table', estimate: 1200 },
      { name: 'fresh', kind: 'table', estimate: null },
      { name: 'active_users', kind: 'view', estimate: null },
    ])
  })
})

const columnRows = [
  { name: 'org_id', type: 'bigint', not_null: true, has_default: false, identity: '', generated: '', primary_key: true },
  { name: 'user_id', type: 'uuid', not_null: true, has_default: false, identity: '', generated: '', primary_key: true },
  { name: 'role', type: 'text', not_null: false, has_default: true, identity: '', generated: '', primary_key: false },
]

describe('useColumns', () => {
  it('returns columns and the primary key', async () => {
    database(() => columnRows)
    const { result } = renderHookWithClient(() => useColumns('r1', { schema: 'public', table: 'memberships' }))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.columns.map((c) => [c.name, c.type, c.primaryKey])).toEqual([
      ['org_id', 'bigint', true],
      ['user_id', 'uuid', true],
      ['role', 'text', false],
    ])
    expect(result.current.data?.primaryKey).toEqual(['org_id', 'user_id'])
  })
})

describe('useRows', () => {
  it('fetches one page plus one row to know whether there is a next page', async () => {
    const sent = database(() => Array.from({ length: 51 }, (_, i) => ({ id: String(i) })))
    const { result } = renderHookWithClient(() =>
      useRows('r1', { schema: 'public', table: 'people', columns: ['id'], sort: { column: 'id', direction: 'asc' }, page: 1 }),
    )
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(sent[0]).toContain('order by t."id" asc nulls last limit 51 offset 50')
    expect(result.current.data?.rows).toHaveLength(50)
    expect(result.current.data?.hasMore).toBe(true)
  })
})

describe('useRowChange', () => {
  it('deletes a row by its key and refreshes the rows', async () => {
    const sent = database((sql) => (sql.startsWith('select') ? [{ id: '1' }] : [{ changed: 1 }]))
    const table = { schema: 'public', table: 'people' }
    const { result } = renderHookWithClient(() => ({
      rows: useRows('r1', { ...table, columns: ['id'], sort: null, page: 0 }),
      change: useRowChange('r1', table),
    }))
    await waitFor(() => expect(result.current.rows.isSuccess).toBe(true))

    await act(() => result.current.change.mutateAsync({ kind: 'delete', key: { id: '1' } }))
    expect(sent).toContain(`delete from "public"."people" where "id" = '1' returning 1 as changed`)
    await waitFor(() => expect(sent.filter((s) => s.startsWith('select'))).toHaveLength(2))
  })

  it('fails when the row is gone, instead of reporting a change that did not happen', async () => {
    database(() => [])
    const { result } = renderHookWithClient(() => useRowChange('r1', { schema: 'public', table: 'people' }))
    await expect(
      act(() => result.current.mutateAsync({ kind: 'update', key: { id: '1' }, set: { name: 'x' } })),
    ).rejects.toThrow(/not there any more/)
  })
})
