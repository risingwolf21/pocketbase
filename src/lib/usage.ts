import type { components } from '@/api/schema'
import { logTime } from './logs'

type ApiCountRow = NonNullable<components['schemas']['V1GetUsageApiCountResponse_Output']['result']>[number]
type DiskMetrics = components['schemas']['DiskUtilMetricsResponse_Output']['metrics']

/** Windows the usage endpoint accepts, as shown on the Usage page. */
export const USAGE_INTERVALS = [
  { id: '1hr', label: '1 hour' },
  { id: '3hr', label: '3 hours' },
  { id: '1day', label: '1 day' },
  { id: '7day', label: '7 days' },
] as const

export type UsageInterval = (typeof USAGE_INTERVALS)[number]['id']

export function isUsageInterval(value: unknown): value is UsageInterval {
  return USAGE_INTERVALS.some((i) => i.id === value)
}

export const SERVICES = [
  { id: 'rest', label: 'REST' },
  { id: 'auth', label: 'Auth' },
  { id: 'storage', label: 'Storage' },
  { id: 'realtime', label: 'Realtime' },
] as const

export type ServiceId = (typeof SERVICES)[number]['id']

export type ApiCountPoint = { time: number; total: number } & Record<ServiceId, number>

/** Request counts per point in time, oldest first. Rows whose time cannot be read are dropped. */
export function apiCountSeries(rows: ApiCountRow[] | undefined): ApiCountPoint[] {
  const points: ApiCountPoint[] = []
  for (const r of rows ?? []) {
    const time = logTime(r.timestamp)
    if (time === null) continue
    const rest = r.total_rest_requests ?? 0
    const auth = r.total_auth_requests ?? 0
    const storage = r.total_storage_requests ?? 0
    const realtime = r.total_realtime_requests ?? 0
    points.push({ time, rest, auth, storage, realtime, total: rest + auth + storage + realtime })
  }
  return points.sort((a, b) => a.time - b.time)
}

/** Each service's requests over the whole window, largest first. */
export function serviceTotals(series: ApiCountPoint[]): { id: ServiceId; label: string; total: number }[] {
  return SERVICES.map(({ id, label }) => ({ id, label, total: series.reduce((sum, p) => sum + p[id], 0) })).sort(
    (a, b) => b.total - a.total,
  )
}

/** Clean axis ticks from zero to at least `max`, about four steps of 1, 2, 2.5 or 5 times a power of ten. */
export function niceTicks(max: number, steps = 4): number[] {
  if (!(max > 0)) return [0, 1]
  const rough = max / steps
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? 10 * power
  const ticks = [0]
  while (ticks[ticks.length - 1] < max) ticks.push(Number((ticks.length * step).toPrecision(12)))
  return ticks
}

const full = new Intl.NumberFormat('en-US')
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })

/** 1,284 under ten thousand; 12.9K and 4.2M above. */
export function compactNumber(n: number): string {
  return Math.abs(n) < 10_000 ? full.format(n) : compact.format(n)
}

export type DiskLevel = 'ok' | 'warning' | 'critical'

/** The database disk's used share. Over 75% is a warning, over 90% critical. */
export function diskUsage(metrics: DiskMetrics) {
  const size = metrics.fs_size_bytes
  const used = metrics.fs_used_bytes
  const ratio = size > 0 ? used / size : 0
  const level: DiskLevel = ratio > 0.9 ? 'critical' : ratio > 0.75 ? 'warning' : 'ok'
  return { used, size, free: metrics.fs_avail_bytes, ratio, level }
}

/** A time on the chart's axis: the clock for windows up to a day, the date for longer ones. */
export function axisTime(time: number, interval: UsageInterval, timeZone?: string): string {
  const date = new Date(time)
  return interval === '7day'
    ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone })
    : date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone })
}
