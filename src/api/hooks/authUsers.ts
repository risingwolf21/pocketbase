import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { pathSegments } from '../dataPlane'
import { doNotPersist, useGetDataPlane } from './dataPlane'

/** A user as the project's Auth admin API returns it (the fields Supadeck shows). */
export type AuthUser = {
  id: string
  email?: string
  phone?: string
  created_at: string
  last_sign_in_at?: string | null
  email_confirmed_at?: string | null
  banned_until?: string | null
  is_anonymous?: boolean
  app_metadata: Record<string, unknown>
  user_metadata: Record<string, unknown>
  [field: string]: unknown
}

export type UsersPage = { users: AuthUser[]; hasMore: boolean }
export type UsersQuery = { page: number; filter: string }

export const PER_PAGE = 50
/** About a hundred years: the Auth API's way to ban until further notice. */
const BAN_FOREVER = '876000h'

export const authKeys = {
  all: (ref: string) => ['projects', ref, 'auth'] as const,
  list: (ref: string, query: UsersQuery) => ['projects', ref, 'auth', 'users', query] as const,
}

export function isBanned(user: Pick<AuthUser, 'banned_until'>, now = Date.now()): boolean {
  return !!user.banned_until && Date.parse(user.banned_until) > now
}

/**
 * One page of the project's users, optionally filtered by the Auth API (email or name contains the text).
 * Personal data read with the secret key, so it stays in memory only.
 */
export function useAuthUsers(ref: string, { page, filter = '' }: { page: number; filter?: string }) {
  const plane = useGetDataPlane(ref)
  return useQuery({
    queryKey: authKeys.list(ref, { page, filter }),
    meta: doNotPersist,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<UsersPage> => {
      const data = await (await plane()).request<{ users?: AuthUser[] }>('/auth/v1/admin/users', {
        query: { page, per_page: PER_PAGE, filter: filter.trim() || undefined },
      })
      const users = data?.users ?? []
      return { users, hasMore: users.length >= PER_PAGE }
    },
  })
}

function updateCachedUsers(queryClient: QueryClient, ref: string, change: (users: AuthUser[]) => AuthUser[]) {
  queryClient.setQueriesData<UsersPage>({ queryKey: [...authKeys.all(ref), 'users'] }, (page) =>
    page ? { ...page, users: change(page.users) } : page,
  )
}

export function useInviteUser(ref: string) {
  const plane = useGetDataPlane(ref)
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (email: string) => (await plane()).request<AuthUser>('/auth/v1/invite', { method: 'POST', json: { email } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: authKeys.all(ref) }),
  })
}

export function useBanUser(ref: string) {
  const plane = useGetDataPlane(ref)
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ban }: { id: string; ban: boolean }) =>
      (await plane()).request<AuthUser>(`/auth/v1/admin/users/${pathSegments(id)}`, {
        method: 'PUT',
        json: { ban_duration: ban ? BAN_FOREVER : 'none' },
      }),
    onSuccess: (updated, { id }) =>
      updateCachedUsers(queryClient, ref, (users) =>
        users.map((u) => (u.id === id ? { ...u, banned_until: updated?.banned_until ?? null } : u)),
      ),
  })
}

export function useDeleteUser(ref: string) {
  const plane = useGetDataPlane(ref)
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => (await plane()).request(`/auth/v1/admin/users/${pathSegments(id)}`, { method: 'DELETE' }),
    onSuccess: (_data, id) => updateCachedUsers(queryClient, ref, (users) => users.filter((u) => u.id !== id)),
  })
}
