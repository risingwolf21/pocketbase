import { useCallback, useMemo } from 'react'
import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query'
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

/** A client for the project's own Auth and Storage APIs, once its key is in memory. */
export function useDataPlane(ref: string, { enabled = true } = {}) {
  const api = useApi()
  const key = useQuery({ ...serviceKeyOptions(api, ref), enabled })
  const client = useMemo<DataPlane | undefined>(() => (key.data ? createDataPlane(ref, key.data) : undefined), [ref, key.data])
  return { client, error: key.error, isPending: !client && !key.error }
}

/** For query and mutation functions: resolves the client, fetching the key first if it is not in memory. */
export function useGetDataPlane(ref: string): () => Promise<DataPlane> {
  const api = useApi()
  const queryClient = useQueryClient()
  return useCallback(
    async () => createDataPlane(ref, await queryClient.ensureQueryData(serviceKeyOptions(api, ref))),
    [api, queryClient, ref],
  )
}
