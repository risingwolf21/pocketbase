import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { addToHistory, clearHistory, deleteSaved, getHistory, getSaved, saveQuery, useHistory, useSaved } from './history'

describe('query history', () => {
  it('keeps the latest query first, per project', () => {
    addToHistory('proj-a', 'select 1', 1000)
    addToHistory('proj-a', 'select 2', 2000)
    addToHistory('proj-b', 'select 3', 3000)

    expect(getHistory('proj-a')).toEqual([
      { sql: 'select 2', at: 2000 },
      { sql: 'select 1', at: 1000 },
    ])
    expect(getHistory('proj-b')).toEqual([{ sql: 'select 3', at: 3000 }])
  })
})

describe('query history limits', () => {
  it('keeps only the last 50 queries', () => {
    for (let i = 1; i <= 55; i++) addToHistory('p', `select ${i}`, i)
    const history = getHistory('p')
    expect(history).toHaveLength(50)
    expect(history[0].sql).toBe('select 55')
    expect(history.at(-1)!.sql).toBe('select 6')
  })

  it('moves a repeated query to the top instead of listing it twice', () => {
    addToHistory('p', 'select 1', 1)
    addToHistory('p', 'select 2', 2)
    addToHistory('p', '  select 1\n', 3)
    expect(getHistory('p')).toEqual([
      { sql: 'select 1', at: 3 },
      { sql: 'select 2', at: 2 },
    ])
  })

  it('ignores blank queries', () => {
    addToHistory('p', '   \n', 1)
    expect(getHistory('p')).toEqual([])
  })

  it('reads damaged storage as an empty history', () => {
    localStorage.setItem('supadeck.sqlHistory.p', '{not json')
    expect(getHistory('p')).toEqual([])
    addToHistory('p', 'select 1', 1)
    expect(getHistory('p')).toEqual([{ sql: 'select 1', at: 1 }])
  })
})

describe('clearHistory', () => {
  it('forgets one project\'s history only', () => {
    addToHistory('a', 'select 1', 1)
    addToHistory('b', 'select 2', 2)
    clearHistory('a')
    expect(getHistory('a')).toEqual([])
    expect(getHistory('b')).toHaveLength(1)
  })
})

describe('saved queries', () => {
  it('saves named queries per project, newest first, and deletes them', () => {
    const first = saveQuery('a', 'Active users', 'select * from users', 1)
    saveQuery('a', 'Orders', 'select * from orders', 2)
    saveQuery('b', 'Other', 'select 1', 3)

    expect(getSaved('a').map((q) => q.name)).toEqual(['Orders', 'Active users'])
    deleteSaved('a', first.id)
    expect(getSaved('a').map((q) => q.name)).toEqual(['Orders'])
    expect(getSaved('b')).toHaveLength(1)
  })

  it('replaces the SQL of a query saved again under the same name', () => {
    saveQuery('a', 'Report', 'select 1', 1)
    saveQuery('a', ' Report ', 'select 2', 2)
    expect(getSaved('a')).toEqual([expect.objectContaining({ name: 'Report', sql: 'select 2', savedAt: 2 })])
  })
})

describe('useHistory and useSaved', () => {
  it('update when a query is added or saved', () => {
    const history = renderHook(() => useHistory('a'))
    const saved = renderHook(() => useSaved('a'))
    expect(history.result.current).toEqual([])

    act(() => addToHistory('a', 'select 1', 1))
    act(() => void saveQuery('a', 'One', 'select 1', 1))

    expect(history.result.current).toEqual([{ sql: 'select 1', at: 1 }])
    expect(saved.result.current.map((q) => q.name)).toEqual(['One'])
  })
})
