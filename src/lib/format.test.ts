import { describe, expect, it } from 'vitest'
import { formatLogTime, formatBytes } from './format'

describe('formatLogTime', () => {
  it('shows the day and the time to the millisecond on a 24-hour clock', () => {
    const text = formatLogTime(Date.parse('2026-12-20T21:04:06.215Z'), 'UTC')
    expect(text).toContain('Dec 20')
    expect(text).toContain('21:04:06.215')
  })
})

describe('formatBytes', () => {
  it.each([
    [0, '0 B'],
    [999, '999 B'],
    [1536, '1.5 KB'],
    [10 * 1024 * 1024, '10 MB'],
    [3.25 * 1024 ** 3, '3.3 GB'],
  ])('formats %d as %s', (bytes, text) => {
    expect(formatBytes(bytes)).toBe(text)
  })
})
