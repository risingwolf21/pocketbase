import { describe, expect, it } from 'vitest'
import { apiCountSeries, axisTime, compactNumber, diskUsage, niceTicks, serviceTotals } from './usage'

const row = (timestamp: string, rest = 0, auth = 0, storage = 0, realtime = 0) => ({
  timestamp,
  total_rest_requests: rest,
  total_auth_requests: auth,
  total_storage_requests: storage,
  total_realtime_requests: realtime,
})

describe('apiCountSeries', () => {
  it('turns API rows into points in time order with a total per point', () => {
    const series = apiCountSeries([row('2026-12-20T10:00:00Z', 5, 1, 0, 2), row('2026-12-20T09:00:00Z', 3)])
    expect(series).toEqual([
      { time: Date.UTC(2026, 11, 20, 9), rest: 3, auth: 0, storage: 0, realtime: 0, total: 3 },
      { time: Date.UTC(2026, 11, 20, 10), rest: 5, auth: 1, storage: 0, realtime: 2, total: 8 },
    ])
  })

  it('reads timestamps without a zone as UTC and drops rows with unreadable times', () => {
    const series = apiCountSeries([row('2026-12-20 09:00:00', 1), row('not a date', 4)])
    expect(series.map((p) => p.time)).toEqual([Date.UTC(2026, 11, 20, 9)])
  })

  it('is empty without rows', () => {
    expect(apiCountSeries(undefined)).toEqual([])
  })
})

describe('serviceTotals', () => {
  it('sums each service over the window, largest first', () => {
    const series = apiCountSeries([row('2026-12-20T09:00:00Z', 3, 4, 0, 1), row('2026-12-20T10:00:00Z', 5, 0, 2, 0)])
    expect(serviceTotals(series)).toEqual([
      { id: 'rest', label: 'REST', total: 8 },
      { id: 'auth', label: 'Auth', total: 4 },
      { id: 'storage', label: 'Storage', total: 2 },
      { id: 'realtime', label: 'Realtime', total: 1 },
    ])
  })
})

describe('niceTicks', () => {
  it('steps by 1, 2, 2.5 or 5 times a power of ten up to at least the maximum', () => {
    expect(niceTicks(950)).toEqual([0, 250, 500, 750, 1000])
    expect(niceTicks(8)).toEqual([0, 2, 4, 6, 8])
    expect(niceTicks(12_300)).toEqual([0, 5000, 10_000, 15_000])
  })

  it('still draws a scale when everything is zero', () => {
    expect(niceTicks(0)).toEqual([0, 1])
  })
})

describe('compactNumber', () => {
  it('prints in full under ten thousand and compact above', () => {
    expect(compactNumber(1284)).toBe('1,284')
    expect(compactNumber(12_900)).toBe('12.9K')
    expect(compactNumber(4_200_000)).toBe('4.2M')
  })
})

describe('diskUsage', () => {
  it('gives the used share and how worrying it is', () => {
    const gb = 1024 ** 3
    expect(diskUsage({ fs_size_bytes: 8 * gb, fs_used_bytes: 2 * gb, fs_avail_bytes: 6 * gb })).toEqual({
      used: 2 * gb,
      size: 8 * gb,
      free: 6 * gb,
      ratio: 0.25,
      level: 'ok',
    })
    expect(diskUsage({ fs_size_bytes: 10, fs_used_bytes: 8, fs_avail_bytes: 2 }).level).toBe('warning')
    expect(diskUsage({ fs_size_bytes: 10, fs_used_bytes: 9.5, fs_avail_bytes: 0.5 }).level).toBe('critical')
  })

  it('does not divide by a zero size', () => {
    expect(diskUsage({ fs_size_bytes: 0, fs_used_bytes: 0, fs_avail_bytes: 0 }).ratio).toBe(0)
  })
})

describe('axisTime', () => {
  const t = Date.UTC(2026, 11, 20, 9, 5)
  it('shows the clock for windows up to a day and the date for longer ones', () => {
    expect(axisTime(t, '1day', 'UTC')).toMatch(/^09.05$/)
    expect(axisTime(t, '7day', 'UTC')).toMatch(/Dec.*20|20.*Dec/)
  })
})
