import { describe, expect, it } from 'vitest'
import type { Lint } from '@/api/types'
import { affectedObject, countByLevel, fixSql, groupByLevel } from './advisors'

function lint(overrides: Partial<Lint>): Lint {
  return {
    name: 'rls_disabled_in_public',
    title: 'RLS Disabled in Public',
    level: 'ERROR',
    facing: 'EXTERNAL',
    categories: ['SECURITY'],
    description: 'Detects tables without RLS.',
    detail: 'Table `public.orders` is public, but RLS has not been enabled.',
    remediation: 'https://supabase.com/docs/guides/database/database-linter?lint=0013_rls_disabled_in_public',
    metadata: { schema: 'public', name: 'orders', type: 'table' },
    cache_key: 'rls_disabled_in_public_public_orders',
    ...overrides,
  }
}

describe('groupByLevel', () => {
  it('groups errors, then warnings, then info, leaving out empty levels', () => {
    const a = lint({ cache_key: 'a', level: 'INFO' })
    const b = lint({ cache_key: 'b', level: 'ERROR' })
    const c = lint({ cache_key: 'c', level: 'INFO' })
    expect(groupByLevel([a, b, c])).toEqual([
      { level: 'ERROR', lints: [b] },
      { level: 'INFO', lints: [a, c] },
    ])
  })
})

describe('countByLevel', () => {
  it('counts each level', () => {
    expect(countByLevel([lint({ level: 'WARN' }), lint({ level: 'WARN' }), lint({ level: 'ERROR' })])).toEqual({
      ERROR: 1,
      WARN: 2,
      INFO: 0,
    })
  })
})

describe('affectedObject', () => {
  it('names the schema-qualified object and its kind', () => {
    expect(affectedObject(lint({}))).toEqual({ name: 'public.orders', kind: 'table' })
  })

  it('falls back to the entity, and to nothing for project-wide lints', () => {
    expect(affectedObject(lint({ metadata: { entity: 'Auth', type: 'auth' } }))).toEqual({ name: 'Auth', kind: 'auth' })
    expect(affectedObject(lint({ metadata: undefined }))).toBeNull()
  })
})

describe('fixSql', () => {
  it('enables row level security on the affected table, quoting its name', () => {
    expect(fixSql(lint({ metadata: { schema: 'public', name: 'Order "items"', type: 'table' } }))).toBe(
      'alter table "public"."Order ""items""" enable row level security;',
    )
    expect(fixSql(lint({ name: 'policy_exists_rls_disabled' }))).toBe(
      'alter table "public"."orders" enable row level security;',
    )
  })

  it('offers nothing when the fix needs judgement or the table is unknown', () => {
    expect(fixSql(lint({ name: 'unused_index', metadata: { schema: 'public', name: 'orders_idx', type: 'table' } }))).toBeNull()
    expect(fixSql(lint({ metadata: { entity: 'Auth' } }))).toBeNull()
  })
})
