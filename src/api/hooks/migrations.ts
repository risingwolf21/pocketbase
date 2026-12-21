import { useQuery } from '@tanstack/react-query'
import { unwrap } from '../client'
import type { Backups, Migration, MigrationDetail } from '../types'
import { useApi } from '../useApi'

export const migrationKeys = {
  list: (ref: string) => ['projects', ref, 'migrations'] as const,
  detail: (ref: string, version: string) => ['projects', ref, 'migrations', version] as const,
  backups: (ref: string) => ['projects', ref, 'backups'] as const,
}

/** Migrations applied to the project's database, newest first. */
export function useMigrations(ref: string) {
  const api = useApi()
  return useQuery({
    queryKey: migrationKeys.list(ref),
    queryFn: async (): Promise<Migration[]> => {
      const list = await unwrap(api.GET('/v1/projects/{ref}/database/migrations', { params: { path: { ref } } }))
      return [...list].sort((a, b) => b.version.localeCompare(a.version))
    },
  })
}

/** One migration's SQL statements. An applied migration never changes, so it stays fresh. */
export function useMigration(ref: string, version: string, { enabled = true } = {}) {
  const api = useApi()
  return useQuery({
    queryKey: migrationKeys.detail(ref, version),
    enabled,
    staleTime: Infinity,
    queryFn: (): Promise<MigrationDetail> =>
      unwrap(api.GET('/v1/projects/{ref}/database/migrations/{version}', { params: { path: { ref, version } } })),
  })
}

/** Daily backups, newest first, with whether point-in-time recovery is on. */
export function useBackups(ref: string) {
  const api = useApi()
  return useQuery({
    queryKey: migrationKeys.backups(ref),
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<Backups> => {
      const data = await unwrap(api.GET('/v1/projects/{ref}/database/backups', { params: { path: { ref } } }))
      return { ...data, backups: [...data.backups].sort((a, b) => b.inserted_at.localeCompare(a.inserted_at)) }
    },
  })
}
