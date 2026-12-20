import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiCountSeries, type ApiCountPoint, type UsageInterval } from '@/lib/usage'
import { ApiError, messageFrom, unwrap } from '../client'
import type { Disk, DiskUtil } from '../types'
import { useApi } from '../useApi'

export const usageKeys = {
  apiCounts: (ref: string, interval: UsageInterval) => ['projects', ref, 'usage', 'api-counts', interval] as const,
  requestsCount: (ref: string) => ['projects', ref, 'usage', 'requests-count'] as const,
  diskUtil: (ref: string) => ['projects', ref, 'disk', 'util'] as const,
  disk: (ref: string) => ['projects', ref, 'disk', 'config'] as const,
}

/** The analytics endpoints answer 200 with an `error` field when their query fails. */
function throwIfFailed(data: { error?: unknown }) {
  if (data.error) throw new ApiError('http', messageFrom(data.error) ?? 'Usage could not be read. Try again later.')
}

/** Requests per service over time for one window. Keeps the previous window on screen while a new one loads. */
export function useApiCounts(ref: string, interval: UsageInterval) {
  const api = useApi()
  return useQuery({
    queryKey: usageKeys.apiCounts(ref, interval),
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<ApiCountPoint[]> => {
      const data = await unwrap(
        api.GET('/v1/projects/{ref}/analytics/endpoints/usage.api-counts', {
          params: { path: { ref }, query: { interval } },
        }),
      )
      throwIfFailed(data)
      return apiCountSeries(data.result)
    },
  })
}

/** Supabase's own total of API requests for the project. */
export function useApiRequestsCount(ref: string) {
  const api = useApi()
  return useQuery({
    queryKey: usageKeys.requestsCount(ref),
    staleTime: 60_000,
    queryFn: async (): Promise<number> => {
      const data = await unwrap(
        api.GET('/v1/projects/{ref}/analytics/endpoints/usage.api-requests-count', { params: { path: { ref } } }),
      )
      throwIfFailed(data)
      return data.result?.[0]?.count ?? 0
    },
  })
}

export function useDiskUtil(ref: string) {
  const api = useApi()
  return useQuery({
    queryKey: usageKeys.diskUtil(ref),
    staleTime: 5 * 60_000,
    queryFn: (): Promise<DiskUtil> => unwrap(api.GET('/v1/projects/{ref}/config/disk/util', { params: { path: { ref } } })),
  })
}

export function useDisk(ref: string) {
  const api = useApi()
  return useQuery({
    queryKey: usageKeys.disk(ref),
    staleTime: 5 * 60_000,
    queryFn: (): Promise<Disk> => unwrap(api.GET('/v1/projects/{ref}/config/disk', { params: { path: { ref } } })),
  })
}
