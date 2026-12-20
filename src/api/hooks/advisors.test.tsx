import { http, HttpResponse } from 'msw'
import { waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { API, server } from '@/test/msw'
import { renderHookWithClient } from '@/test/utils'
import { saveToken } from '@/lib/settings'
import { useAdvisors } from './advisors'

beforeEach(() => saveToken('sbp_test'))

const lint = {
  name: 'unindexed_foreign_keys',
  title: 'Unindexed foreign keys',
  level: 'INFO',
  facing: 'EXTERNAL',
  categories: ['PERFORMANCE'],
  description: 'Identifies foreign key constraints without a covering index.',
  detail: 'Table `public.orders` has a foreign key without a covering index.',
  remediation: 'https://supabase.com/docs/guides/database/database-linter?lint=0001_unindexed_foreign_keys',
  metadata: { schema: 'public', name: 'orders', type: 'table' },
  cache_key: 'unindexed_foreign_keys_public_orders',
}

describe('useAdvisors', () => {
  it.each(['security', 'performance'] as const)('lists the %s lints', async (kind) => {
    server.use(http.get(`${API}/v1/projects/r1/advisors/${kind}`, () => HttpResponse.json({ lints: [lint] })))
    const { result } = renderHookWithClient(() => useAdvisors('r1', kind))
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([lint])
  })

  it('does not ask when disabled', async () => {
    const { result } = renderHookWithClient(() => useAdvisors('r1', 'security', { enabled: false }))
    expect(result.current.fetchStatus).toBe('idle')
  })
})
