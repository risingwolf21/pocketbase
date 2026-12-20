import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import { removeOldestQuery } from '@tanstack/react-query-persist-client'
import { ApiError } from '@/api/client'
import { forgetToken, getSettings, subscribe } from './settings'

function handleError(error: unknown) {
  if (error instanceof ApiError && error.kind === 'unauthorized') forgetToken()
}

export function createQueryClient() {
  const client = new QueryClient({
    queryCache: new QueryCache({ onError: handleError }),
    mutationCache: new MutationCache({ onError: handleError }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 7 * 24 * 60 * 60 * 1000,
        retry: (count, error) => {
          if (error instanceof ApiError && error.kind !== 'network' && error.kind !== 'http') return false
          if (error instanceof ApiError && error.status && error.status < 500) return false
          return count < 2
        },
      },
      // No offline action queue: a mutation started without a network fails at once instead of pausing
      // and replaying later.
      mutations: { retry: false, networkMode: 'always' },
    },
  })

  // Dropping the token also drops everything fetched with it.
  let token = getSettings().token
  subscribe(() => {
    const next = getSettings().token
    if (token && next !== token) {
      client.clear()
      void persister.removeClient()
    }
    token = next
  })

  return client
}

/** Never persist mutations: their variables can hold secrets such as a new project's database password. */
export const dehydrateOptions = { shouldDehydrateMutation: () => false }

export const persister = createSyncStoragePersister({
  storage: typeof window === 'undefined' ? undefined : window.localStorage,
  key: 'supadeck.cache',
  // Pages of table rows can be large. When localStorage is full, drop the oldest queries until the
  // rest fit, rather than failing to save anything.
  retry: removeOldestQuery,
})
