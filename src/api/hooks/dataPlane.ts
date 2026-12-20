import { useCallback } from 'react'
import { queryOptions, useQueryClient } from '@tanstack/react-query'
import { ApiError, unwrap, type Api } from '../client'
import { createDataPlane, pickServiceKey, type DataPlane, type ServiceKey } from '../dataPlane'
import { useApi } from '../useApi'

/**
 * Query meta for data that must stay in memory: the project's secret key and anything read with it that
 * is personal (auth users). `dehydrateOptions` in lib/query.ts leaves these queries out of the cache
 * saved to local storage.
 */
export const doNotPersist = { persist: false } as const

export const dataPlaneKeys = {
  serviceKey: (ref: string) => ['projects', ref, 'service-key'] as const,
}

/** The project's secret (or legacy service_role) key, fetched once per session and kept in memory only. */
function serviceKeyOptions(api: Api, ref: string) {
  return queryOptions({
    queryKey: dataPlaneKeys.serviceKey(ref),
    meta: doNotPersist,
    staleTime: Infinity,
    gcTime: 15 * 60_000,
    queryFn: async (): Promise<ServiceKey> => {
      const keys = await unwrap(
        api.GET('/v1/projects/{ref}/api-keys', { params: { path: { ref }, query: { reveal: 'true' } } }),
      )
      const key = pickServiceKey(keys ?? [])
      if (!key) {
        throw new ApiError(
          'http',
          'This project has no secret or service_role key Supadeck can use. Create a secret key in the dashboard.',
        )
      }
      return key
    },
  })
}

/**
 * For query and mutation functions: resolves a client for the project's own Auth and Storage APIs,
 * fetching the key first if it is not in memory yet.
 */
export function useGetDataPlane(ref: string): () => Promise<DataPlane> {
  const api = useApi()
  const queryClient = useQueryClient()
  return useCallback(async () => {
    const key = dataPlaneKeys.serviceKey(ref)
    const client = createDataPlane(ref, await queryClient.ensureQueryData(serviceKeyOptions(api, ref)))
    const request: DataPlane['request'] = async (path, options) => {
      try {
        return await client.request(path, options)
      } catch (error) {
        // The key was rotated or revoked: forget it so the next try fetches the current one.
        if (error instanceof ApiError && error.status === 401) queryClient.removeQueries({ queryKey: key, exact: true })
        throw error
      }
    }
    return { ...client, request }
  }, [api, queryClient, ref])
}
