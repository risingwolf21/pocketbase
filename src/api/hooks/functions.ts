import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { deployForm, readFunctionBody, type FunctionBody } from '@/lib/functions'
import { unwrap } from '../client'
import type { EdgeFunction } from '../types'
import { useApi } from '../useApi'
import { doNotPersist } from './dataPlane'

export type Secret = { name: string; updated_at?: string }

export const functionKeys = {
  list: (ref: string) => ['projects', ref, 'functions'] as const,
  body: (ref: string, slug: string) => ['projects', ref, 'functions', slug, 'body'] as const,
  secrets: (ref: string) => ['projects', ref, 'secrets'] as const,
}

/** The project's edge functions, most recently changed first. */
export function useFunctions(ref: string) {
  const api = useApi()
  return useQuery({
    queryKey: functionKeys.list(ref),
    queryFn: async () => {
      const list = await unwrap(api.GET('/v1/projects/{ref}/functions', { params: { path: { ref } } }))
      return [...list].sort((a, b) => b.updated_at - a.updated_at)
    },
  })
}

/** A function's deployed source. Not persisted: it can be large and is cheap to fetch again. */
export function useFunctionBody(ref: string, slug: string, { enabled = true } = {}) {
  const api = useApi()
  return useQuery({
    queryKey: functionKeys.body(ref, slug),
    enabled,
    meta: doNotPersist,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<FunctionBody> => {
      const response = await unwrap(
        api
          .GET('/v1/projects/{ref}/functions/{function_slug}/body', {
            params: { path: { ref, function_slug: slug } },
            headers: { Accept: 'multipart/form-data' },
            parseAs: 'stream',
          })
          // With parseAs 'stream' the body is left unread, so the response itself can be parsed.
          .then((result) => ({ ...result, data: result.response })),
      )
      return readFunctionBody(response)
    },
  })
}

function replaceInList(list: EdgeFunction[] | undefined, next: EdgeFunction) {
  return list?.map((f) => (f.slug === next.slug ? { ...f, ...next } : f))
}

export function useSetVerifyJwt(ref: string, slug: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (verifyJwt: boolean) =>
      unwrap(
        api.PATCH('/v1/projects/{ref}/functions/{function_slug}', {
          params: { path: { ref, function_slug: slug } },
          body: { verify_jwt: verifyJwt },
        }),
      ),
    onSuccess: (updated) =>
      queryClient.setQueryData<EdgeFunction[]>(functionKeys.list(ref), (list) => replaceInList(list, updated)),
  })
}

export function useDeleteFunction(ref: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (slug: string) =>
      unwrap(
        api.DELETE('/v1/projects/{ref}/functions/{function_slug}', {
          params: { path: { ref, function_slug: slug } },
          parseAs: 'text',
        }),
      ),
    onSuccess: (_data, slug) => {
      queryClient.setQueryData<EdgeFunction[]>(functionKeys.list(ref), (list) => list?.filter((f) => f.slug !== slug))
      queryClient.removeQueries({ queryKey: functionKeys.body(ref, slug) })
    },
  })
}

export type DeployInput = { slug: string; source: string; fileName?: string; verifyJwt: boolean }

/** Creates or updates a function from one source file. */
export function useDeployFunction(ref: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ slug, source, fileName, verifyJwt }: DeployInput) => {
      const form = deployForm({ name: slug, source, fileName, verifyJwt })
      return unwrap(
        api.POST('/v1/projects/{ref}/functions/deploy', {
          params: { path: { ref }, query: { slug } },
          // The typed body describes the multipart fields; the FormData carries them.
          body: form as never,
          bodySerializer: () => form,
        }),
      )
    },
    onSuccess: (_data, { slug }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: functionKeys.list(ref), exact: true }),
        queryClient.invalidateQueries({ queryKey: functionKeys.body(ref, slug) }),
      ]),
  })
}

/** Secret names and when they changed. The API also sends a digest of each value; it is dropped here. */
export function useSecrets(ref: string) {
  const api = useApi()
  return useQuery({
    queryKey: functionKeys.secrets(ref),
    queryFn: async (): Promise<Secret[]> => {
      const list = await unwrap(api.GET('/v1/projects/{ref}/secrets', { params: { path: { ref } } }))
      return list
        .map(({ name, updated_at }) => ({ name, updated_at }))
        .sort((a, b) => a.name.localeCompare(b.name))
    },
  })
}

/** Adds a secret, or replaces the value of one with the same name. */
export function useSaveSecret(ref: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ name, value }: { name: string; value: string }) =>
      unwrap(
        api.POST('/v1/projects/{ref}/secrets', { params: { path: { ref } }, body: [{ name, value }], parseAs: 'text' }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: functionKeys.secrets(ref) }),
  })
}

export function useDeleteSecret(ref: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (name: string) =>
      unwrap(api.DELETE('/v1/projects/{ref}/secrets', { params: { path: { ref } }, body: [name], parseAs: 'text' })),
    onSuccess: (_data, name) =>
      queryClient.setQueryData<Secret[]>(functionKeys.secrets(ref), (list) => list?.filter((s) => s.name !== name)),
  })
}

/** Why a secret name is not valid, or null. Names starting SUPABASE_ are reserved. */
export function secretNameError(name: string): string | null {
  if (!name) return 'Enter a name.'
  if (/^SUPABASE_/i.test(name)) return 'Names starting with SUPABASE_ are reserved.'
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) return 'Use letters, numbers and _, not starting with a number.'
  return null
}
