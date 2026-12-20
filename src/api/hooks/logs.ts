import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { ApiError, unwrap } from '../client'
import { useApi } from '../useApi'
import { logTime, logsSql, resolveRange, summarise, type LogRow, type LogsFilter, type TimeRange, type Tone } from '@/lib/logs'

/**
 * Log queries share a stricter rate limit (about 30 a minute), so live mode polls no faster than this.
 * TanStack Query pauses the interval while the page is hidden.
 */
export const LIVE_INTERVAL_MS = 30_000

export type LogEntry = {
  id: string
  /** Epoch milliseconds, or null when the timestamp could not be read. */
  time: number | null
  message: string
  badge: string | null
  tone: Tone
  /** The row as the API sent it, for the detail view. */
  row: LogRow
}

export const logKeys = {
  all: (ref: string) => ['projects', ref, 'logs'] as const,
  list: (ref: string, filter: LogsFilter, range: TimeRange) => ['projects', ref, 'logs', filter, range] as const,
}

/** The newest log entries of one source in a time window, newest first. */
export function useLogs(ref: string, { filter, range, live = false }: { filter: LogsFilter; range: TimeRange; live?: boolean }) {
  const api = useApi()
  return useQuery({
    queryKey: logKeys.list(ref, filter, range),
    placeholderData: keepPreviousData,
    refetchInterval: live ? LIVE_INTERVAL_MS : false,
    refetchOnWindowFocus: false,
    // At most one retry, and only for failures that may pass on a second try. An error the logs service
    // sends in the body (bad SQL, too wide a window) fails the same way again and would only spend quota.
    retry: (count, error) =>
      count < 1 && error instanceof ApiError && (error.kind === 'network' || (error.status ?? 0) >= 500),
    // Old windows are rarely revisited; do not let them pile up in the persisted cache.
    gcTime: 30 * 60_000,
    queryFn: async (): Promise<LogEntry[]> => {
      const { start, end } = resolveRange(range)
      const data = await unwrap(
        api.GET('/v1/projects/{ref}/analytics/endpoints/logs', {
          params: {
            path: { ref },
            query: { sql: logsSql(filter), iso_timestamp_start: start, iso_timestamp_end: end },
          },
        }),
      )
      if (data.error) {
        const message = typeof data.error === 'string' ? data.error : data.error.message
        throw new ApiError('http', message || 'The logs query failed.')
      }
      return ((data.result ?? []) as LogRow[]).map((row, index) => ({
        id: typeof row.id === 'string' && row.id ? row.id : String(index),
        time: logTime(row.timestamp),
        message: typeof row.event_message === 'string' ? row.event_message : '',
        ...summarise(filter.source, row),
        row,
      }))
    },
  })
}
