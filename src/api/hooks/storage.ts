import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { unwrap } from '../client'
import { useApi } from '../useApi'
import { useGetDataPlane } from './dataPlane'

export type StorageEntry =
  | { kind: 'folder'; name: string; path: string }
  | { kind: 'file'; name: string; path: string; size?: number; mimetype?: string; updatedAt?: string }

type ListedObject = {
  name: string
  id: string | null
  updated_at?: string | null
  metadata?: { size?: number; mimetype?: string } | null
}

/** Objects per folder listing. Larger folders show the first this many. */
export const LIST_LIMIT = 1000
/** Storage keeps this file to make an empty folder exist; it is not shown. */
const PLACEHOLDER = '.emptyFolderPlaceholder'

export const storageKeys = {
  buckets: (ref: string) => ['projects', ref, 'storage', 'buckets'] as const,
  bucket: (ref: string, bucket: string) => ['projects', ref, 'storage', 'objects', bucket] as const,
  objects: (ref: string, bucket: string, prefix: string) => ['projects', ref, 'storage', 'objects', bucket, prefix] as const,
}

/** An object path for a URL, keeping the slashes between folders. */
export function objectUrlPath(bucket: string, path: string) {
  return [bucket, ...path.split('/')].map(encodeURIComponent).join('/')
}

export function useBuckets(ref: string) {
  const api = useApi()
  return useQuery({
    queryKey: storageKeys.buckets(ref),
    queryFn: async () => {
      const buckets = await unwrap(api.GET('/v1/projects/{ref}/storage/buckets', { params: { path: { ref } } }))
      return [...buckets].sort((a, b) => a.name.localeCompare(b.name))
    },
  })
}

/**
 * One folder level of a bucket: sub-folders first, then files, by name. Listings may be saved for
 * offline reading like other data; the key used to read them never is.
 */
export function useObjects(ref: string, bucket: string, prefix: string) {
  const plane = useGetDataPlane(ref)
  return useQuery({
    queryKey: storageKeys.objects(ref, bucket, prefix),
    queryFn: async (): Promise<StorageEntry[]> => {
      const listed = await (await plane()).request<ListedObject[]>(`/storage/v1/object/list/${encodeURIComponent(bucket)}`, {
        method: 'POST',
        json: { prefix, limit: LIST_LIMIT, offset: 0, sortBy: { column: 'name', order: 'asc' } },
      })
      const folders: StorageEntry[] = []
      const files: StorageEntry[] = []
      for (const item of listed ?? []) {
        if (item.id === null) folders.push({ kind: 'folder', name: item.name, path: `${prefix}${item.name}/` })
        else if (item.name !== PLACEHOLDER)
          files.push({
            kind: 'file',
            name: item.name,
            path: `${prefix}${item.name}`,
            size: item.metadata?.size,
            mimetype: item.metadata?.mimetype,
            updatedAt: item.updated_at ?? undefined,
          })
      }
      const byName = (a: StorageEntry, b: StorageEntry) => a.name.localeCompare(b.name)
      return [...folders.sort(byName), ...files.sort(byName)]
    },
  })
}

/** Uploads a file into a folder. An existing object with the same name is not replaced (the API says so). */
export function useUploadObject(ref: string, bucket: string) {
  const plane = useGetDataPlane(ref)
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ prefix, file }: { prefix: string; file: File }) =>
      (await plane()).request(`/storage/v1/object/${objectUrlPath(bucket, prefix + file.name)}`, {
        method: 'POST',
        body: file,
        headers: { 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'false' },
      }),
    onSuccess: (_data, { prefix }) => queryClient.invalidateQueries({ queryKey: storageKeys.objects(ref, bucket, prefix) }),
  })
}

/** Fetches an object with the project key, for saving on the device. */
export function useDownloadObject(ref: string, bucket: string) {
  const plane = useGetDataPlane(ref)
  return useMutation({
    mutationFn: async (path: string) =>
      (await plane()).request<Blob>(`/storage/v1/object/${objectUrlPath(bucket, path)}`, { parseAs: 'blob' }),
  })
}

export function useDeleteObject(ref: string, bucket: string) {
  const plane = useGetDataPlane(ref)
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (path: string) =>
      (await plane()).request(`/storage/v1/object/${encodeURIComponent(bucket)}`, { method: 'DELETE', json: { prefixes: [path] } }),
    onSuccess: (_data, path) =>
      queryClient.setQueriesData<StorageEntry[]>({ queryKey: storageKeys.bucket(ref, bucket) }, (entries) =>
        entries?.filter((e) => e.path !== path),
      ),
  })
}
