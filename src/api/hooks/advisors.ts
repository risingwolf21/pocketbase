import { useQuery } from '@tanstack/react-query'
import type { Lint } from '../types'
import { unwrap } from '../client'
import { useApi } from '../useApi'

export type AdvisorKind = 'security' | 'performance'

export const advisorKeys = {
  list: (ref: string, kind: AdvisorKind) => ['projects', ref, 'advisors', kind] as const,
}

/** Security or performance lints for a project. They change slowly, so a fetched list stays fresh for minutes. */
export function useAdvisors(ref: string, kind: AdvisorKind, { enabled = true } = {}) {
  const api = useApi()
  return useQuery({
    queryKey: advisorKeys.list(ref, kind),
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Lint[]> => {
      const options = { params: { path: { ref } } }
      const data =
        kind === 'security'
          ? await unwrap(api.GET('/v1/projects/{ref}/advisors/security', options))
          : await unwrap(api.GET('/v1/projects/{ref}/advisors/performance', options))
      return data.lints ?? []
    },
  })
}
