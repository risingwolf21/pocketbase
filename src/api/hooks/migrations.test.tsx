import { http, HttpResponse } from 'msw'
import { waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { API, server } from '@/test/msw'
import { renderHookWithClient } from '@/test/utils'
import { saveToken } from '@/lib/settings'
import { useBackups, useMigration, useMigrations } from './migrations'

beforeEach(() => saveToken('sbp_test'))

describe('useMigrations', () => {
  it('lists applied migrations, newest version first', async () => {
    server.use(
      http.get(`${API}/v1/projects/r1/database/migrations`, () =>
        HttpResponse.json([
          { version: '20261201000000', name: 'create_orders' },
          { version: '20261210000000', name: 'add_total' },
          { version: '20261101000000' },
        ]),
      ),
    )
    const { result } = renderHookWithClient(() => useMigrations('r1'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.map((m) => m.version)).toEqual(['20261210000000', '20261201000000', '20261101000000'])
  })
})

describe('useMigration', () => {
  it('fetches one migration with its statements', async () => {
    server.use(
      http.get(`${API}/v1/projects/r1/database/migrations/20261201000000`, () =>
        HttpResponse.json({ version: '20261201000000', name: 'create_orders', statements: ['create table orders ();'] }),
      ),
    )
    const { result } = renderHookWithClient(() => useMigration('r1', '20261201000000'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.statements).toEqual(['create table orders ();'])
  })
})

describe('useBackups', () => {
  it('lists backups newest first, with the PITR settings', async () => {
    server.use(
      http.get(`${API}/v1/projects/r1/database/backups`, () =>
        HttpResponse.json({
          region: 'eu-central-1',
          walg_enabled: true,
          pitr_enabled: false,
          backups: [
            { id: 1, is_physical_backup: true, status: 'COMPLETED', inserted_at: '2026-12-18T02:00:00Z' },
            { id: 2, is_physical_backup: true, status: 'COMPLETED', inserted_at: '2026-12-19T02:00:00Z' },
          ],
          physical_backup_data: {},
        }),
      ),
    )
    const { result } = renderHookWithClient(() => useBackups('r1'))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.pitr_enabled).toBe(false)
    expect(result.current.data?.backups.map((b) => b.id)).toEqual([2, 1])
  })
})
