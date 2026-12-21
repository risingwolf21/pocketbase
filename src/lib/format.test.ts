import { describe, expect, it } from 'vitest'
import { formatLogTime } from './format'

describe('formatLogTime', () => {
  it('shows the day and the time to the millisecond on a 24-hour clock', () => {
    const text = formatLogTime(Date.parse('2026-12-20T21:04:06.215Z'), 'UTC')
    expect(text).toContain('Dec 20')
    expect(text).toContain('21:04:06.215')
  })
})
