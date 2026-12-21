/**
 * Logs come from the Management API's unified logs stream: one ClickHouse `logs` table with a `source`
 * column per service and per-service fields in the `log_attributes` string map. Every value that comes
 * from the user goes through `literal()`; sources and level conditions come from the fixed tables below.
 */

/** Rows per query. Log queries are rate limited harder than the rest of the API, so no paging. */
export const LOG_LIMIT = 100

export type LogLevel = 'error' | 'warning'

type Levels = Record<LogLevel, { label: string; sql: string }>

const status = (key: string) => `toInt32OrZero(log_attributes['${key}'])`

const httpLevels = (key: string): Levels => ({
  error: { label: '5xx errors', sql: `${status(key)} >= 500` },
  warning: { label: '4xx client errors', sql: `${status(key)} between 400 and 499` },
})

const severityLevels = (error: string, warning: string): Levels => ({
  error: { label: 'Errors', sql: error },
  warning: { label: 'Warnings', sql: warning },
})

const LEVEL = "log_attributes['level']"

export const LOG_SOURCES = [
  { id: 'edge_logs', label: 'API gateway', levels: httpLevels('response.status_code') },
  {
    id: 'postgres_logs',
    label: 'Postgres',
    levels: severityLevels(
      "log_attributes['parsed.error_severity'] in ('ERROR', 'FATAL', 'PANIC')",
      "log_attributes['parsed.error_severity'] = 'WARNING'",
    ),
  },
  { id: 'postgrest_logs', label: 'PostgREST' },
  {
    id: 'auth_logs',
    label: 'Auth',
    levels: severityLevels(
      `${LEVEL} in ('error', 'fatal') or ${status('status')} >= 500`,
      `${LEVEL} in ('warn', 'warning') or ${status('status')} between 400 and 499`,
    ),
  },
  { id: 'auth_audit_logs', label: 'Auth audit' },
  { id: 'storage_logs', label: 'Storage' },
  { id: 'realtime_logs', label: 'Realtime' },
  { id: 'function_edge_logs', label: 'Edge function requests', levels: httpLevels('response.status_code') },
  {
    id: 'function_logs',
    label: 'Edge function console',
    levels: severityLevels(`${LEVEL} in ('error', 'fatal')`, `${LEVEL} in ('warn', 'warning')`),
  },
  { id: 'supavisor_logs', label: 'Shared pooler (Supavisor)' },
  { id: 'pgbouncer_logs', label: 'Dedicated pooler (PgBouncer)' },
] as const satisfies readonly { id: string; label: string; levels?: Levels }[]

export type LogSourceId = (typeof LOG_SOURCES)[number]['id']

export function isLogSource(value: unknown): value is LogSourceId {
  return LOG_SOURCES.some((s) => s.id === value)
}

function levelsOf(source: LogSourceId): Levels | undefined {
  const found = LOG_SOURCES.find((s) => s.id === source)
  return found && 'levels' in found ? found.levels : undefined
}

/** The level filters a source supports, in display order. Empty when it has no levels. */
export function levelOptions(source: LogSourceId): { id: LogLevel; label: string }[] {
  const levels = levelsOf(source)
  return levels ? (['error', 'warning'] as const).map((id) => ({ id, label: levels[id].label })) : []
}

export type LogsFilter = {
  source: LogSourceId
  search?: string
  level?: LogLevel
  /** Edge function sources only: the function's id, which their rows carry as the function_id attribute. */
  functionId?: string
}

/** ClickHouse SQL for the newest entries of one source. The time range goes in request parameters. */
export function logsSql({ source, search, level, functionId }: LogsFilter): string {
  const where = [`source = ${literal(source)}`]
  if (functionId) where.push(`log_attributes['function_id'] = ${literal(functionId)}`)
  const text = search?.trim()
  if (text) where.push(`event_message ilike ${literal(`%${likeEscape(text)}%`)}`)
  const condition = level && levelsOf(source)?.[level].sql
  if (condition) where.push(`(${condition})`)
  return `select id, timestamp, event_message, severity_text, log_attributes from logs where ${where.join(' and ')} order by timestamp desc limit ${LOG_LIMIT}`
}

/** A ClickHouse string literal: backslash is an escape character, so double it as well as the quote. */
function literal(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`
}

/** Make %, _ and backslash match themselves in a LIKE pattern. */
function likeEscape(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`)
}

export const RANGE_PRESETS = [
  { id: '15m', label: '15 min', minutes: 15 },
  { id: '1h', label: '1 hour', minutes: 60 },
  { id: '24h', label: '24 hours', minutes: 24 * 60 },
] as const

export type RangePreset = (typeof RANGE_PRESETS)[number]['id']

/** A window ending now, or fixed start and end times in epoch milliseconds. */
export type TimeRange = { preset: RangePreset } | { start: number; end: number }

/** The API refuses windows longer than this. */
export const MAX_RANGE_MS = 24 * 60 * 60 * 1000

/** The ISO timestamps to send. Presets are resolved at request time, so a refresh moves the window. */
export function resolveRange(range: TimeRange, now = Date.now()): { start: string; end: string } {
  if ('preset' in range) {
    const minutes = RANGE_PRESETS.find((p) => p.id === range.preset)!.minutes
    return { start: new Date(now - minutes * 60_000).toISOString(), end: new Date(now).toISOString() }
  }
  return { start: new Date(range.start).toISOString(), end: new Date(range.end).toISOString() }
}

/** Why a custom range cannot be queried, or null when it can. */
export function customRangeError(start: number, end: number, now = Date.now()): string | null {
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 'Pick a start and an end.'
  if (end <= start) return 'The end must be after the start.'
  if (end - start > MAX_RANGE_MS) return 'Logs can be searched 24 hours at a time. Shorten the range.'
  if (start >= now) return 'The range is in the future.'
  return null
}

/**
 * Epoch milliseconds for a log row's timestamp. ClickHouse sends UTC without a zone
 * (2026-06-22T09:34:06.215000); older responses sent microseconds since the epoch.
 */
export function logTime(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.floor(value / 1000) : null
  if (typeof value !== 'string') return null
  // Some browsers reject more than three fraction digits.
  const iso = value.replace(' ', 'T').replace(/(\.\d{3})\d+/, '$1')
  const ms = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`)
  return Number.isNaN(ms) ? null : ms
}

export type LogRow = Record<string, unknown>
export type Tone = 'error' | 'warning' | 'ok' | 'neutral'

/** A short label for a row (status code or severity) and how alarming it is. */
export function summarise(source: LogSourceId, row: LogRow): { badge: string | null; tone: Tone } {
  const attrs = attributes(row)
  const statusCode =
    source === 'edge_logs' || source === 'function_edge_logs'
      ? attrs['response.status_code']
      : source === 'auth_logs' && !attrs.level
        ? attrs.status
        : undefined
  if (statusCode) {
    const code = Number(statusCode)
    return { badge: statusCode, tone: code >= 500 ? 'error' : code >= 400 ? 'warning' : code > 0 ? 'ok' : 'neutral' }
  }
  const severity =
    attrs['parsed.error_severity'] ?? attrs.level ?? (typeof row.severity_text === 'string' ? row.severity_text : '')
  if (!severity) return { badge: null, tone: 'neutral' }
  const s = severity.toLowerCase()
  const tone: Tone = ['error', 'fatal', 'panic'].includes(s) ? 'error' : s.startsWith('warn') ? 'warning' : 'neutral'
  return { badge: severity, tone }
}

/** The row's log_attributes as a plain string map, whatever shape the API sent it in. */
export function attributes(row: LogRow): Record<string, string> {
  const value = row.log_attributes
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]))
}
