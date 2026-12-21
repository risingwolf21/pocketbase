import { describe, expect, it } from 'vitest'
import { customRangeError, levelOptions, logTime, logsSql, resolveRange, summarise } from './logs'

describe('logsSql', () => {
  it('selects the newest entries of one source', () => {
    expect(logsSql({ source: 'edge_logs' })).toBe(
      "select id, timestamp, event_message, severity_text, log_attributes from logs where source = 'edge_logs' order by timestamp desc limit 100",
    )
  })

  it('searches the message case-insensitively, matching quotes, backslashes and wildcards literally', () => {
    expect(logsSql({ source: 'postgres_logs', search: String.raw`50%_off\'s` })).toContain(
      String.raw`and event_message ilike '%50\\%\\_off\\\\''s%'`,
    )
  })

  it('ignores a blank search', () => {
    expect(logsSql({ source: 'postgres_logs', search: '   ' })).not.toContain('ilike')
  })

  it('filters API gateway requests by HTTP status class', () => {
    expect(logsSql({ source: 'edge_logs', level: 'error' })).toContain(
      "and (toInt32OrZero(log_attributes['response.status_code']) >= 500) order by",
    )
    expect(logsSql({ source: 'edge_logs', level: 'warning' })).toContain(
      "and (toInt32OrZero(log_attributes['response.status_code']) between 400 and 499) order by",
    )
  })

  it('filters Postgres by error severity', () => {
    expect(logsSql({ source: 'postgres_logs', level: 'error' })).toContain(
      "and (log_attributes['parsed.error_severity'] in ('ERROR', 'FATAL', 'PANIC'))",
    )
  })

  it("narrows edge function logs to one function by its id, quoted", () => {
    expect(logsSql({ source: 'function_logs', functionId: "f1'x" })).toContain(
      "where source = 'function_logs' and log_attributes['function_id'] = 'f1''x' order by",
    )
  })

  it('keeps an either-or level condition together', () => {
    expect(logsSql({ source: 'auth_logs', level: 'error' })).toContain(
      "and (log_attributes['level'] in ('error', 'fatal') or toInt32OrZero(log_attributes['status']) >= 500)",
    )
  })

  it('ignores a level on a source that has none', () => {
    expect(logsSql({ source: 'realtime_logs', level: 'error' })).toBe(logsSql({ source: 'realtime_logs' }))
  })
})

describe('levelOptions', () => {
  it('names levels by status class for HTTP sources and by severity for the rest', () => {
    expect(levelOptions('function_edge_logs').map((o) => o.label)).toEqual(['5xx errors', '4xx client errors'])
    expect(levelOptions('function_logs').map((o) => o.label)).toEqual(['Errors', 'Warnings'])
    expect(levelOptions('storage_logs')).toEqual([])
  })
})

describe('resolveRange', () => {
  const now = Date.parse('2026-12-20T12:00:00Z')

  it('ends a preset now and starts it the preset length before', () => {
    expect(resolveRange({ preset: '15m' }, now)).toEqual({
      start: '2026-12-20T11:45:00.000Z',
      end: '2026-12-20T12:00:00.000Z',
    })
    expect(resolveRange({ preset: '24h' }, now).start).toBe('2026-12-19T12:00:00.000Z')
  })

  it('passes a custom range through', () => {
    const range = { start: Date.parse('2026-12-01T08:00:00Z'), end: Date.parse('2026-12-01T09:30:00Z') }
    expect(resolveRange(range, now)).toEqual({ start: '2026-12-01T08:00:00.000Z', end: '2026-12-01T09:30:00.000Z' })
  })
})

describe('customRangeError', () => {
  const now = Date.parse('2026-12-20T12:00:00Z')
  const at = (iso: string) => Date.parse(iso)

  it('accepts up to 24 hours', () => {
    expect(customRangeError(at('2026-12-19T12:00:00Z'), at('2026-12-20T12:00:00Z'), now)).toBeNull()
  })

  it('rejects an end before the start, a range over 24 hours and a range in the future', () => {
    expect(customRangeError(at('2026-12-20T10:00:00Z'), at('2026-12-20T09:00:00Z'), now)).toMatch(/after the start/)
    expect(customRangeError(at('2026-12-19T11:59:00Z'), at('2026-12-20T12:00:00Z'), now)).toMatch(/24 hours/)
    expect(customRangeError(at('2026-12-20T13:00:00Z'), at('2026-12-20T14:00:00Z'), now)).toMatch(/future/)
  })

  it('rejects dates it cannot read', () => {
    expect(customRangeError(NaN, now, now)).toMatch(/start and an end/)
  })
})

describe('logTime', () => {
  it('reads ClickHouse timestamps as UTC', () => {
    expect(logTime('2026-06-22T09:34:06.215000')).toBe(Date.parse('2026-06-22T09:34:06.215Z'))
    expect(logTime('2026-06-22 09:34:06')).toBe(Date.parse('2026-06-22T09:34:06Z'))
  })

  it('reads microseconds since the epoch, as older log responses use', () => {
    expect(logTime(1_782_120_846_215_000)).toBe(1_782_120_846_215)
  })

  it('returns null for anything else', () => {
    expect(logTime('soon')).toBeNull()
    expect(logTime(undefined)).toBeNull()
  })
})

describe('summarise', () => {
  it('labels HTTP rows by status code', () => {
    expect(summarise('edge_logs', { log_attributes: { 'response.status_code': '404' } })).toEqual({ badge: '404', tone: 'warning' })
    expect(summarise('function_edge_logs', { log_attributes: { 'response.status_code': '201' } })).toEqual({ badge: '201', tone: 'ok' })
  })

  it('labels other rows by severity', () => {
    expect(summarise('postgres_logs', { log_attributes: { 'parsed.error_severity': 'FATAL' } })).toEqual({ badge: 'FATAL', tone: 'error' })
    expect(summarise('auth_logs', { log_attributes: { level: 'warning', status: '200' } })).toEqual({ badge: 'warning', tone: 'warning' })
    expect(summarise('realtime_logs', { severity_text: 'INFO', log_attributes: {} })).toEqual({ badge: 'INFO', tone: 'neutral' })
    expect(summarise('storage_logs', { log_attributes: {} })).toEqual({ badge: null, tone: 'neutral' })
  })
})
