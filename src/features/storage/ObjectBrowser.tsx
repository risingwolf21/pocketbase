import { useId, useState } from 'react'
import { Download, File as FileIcon, Folder, FolderOpen, Loader2, Trash2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { LIST_LIMIT, useDeleteObject, useDownloadObject, useObjects, useUploadObject, type StorageEntry } from '@/api/hooks/storage'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { ErrorNotice } from '@/components/ErrorNotice'
import { Freshness } from '@/components/Freshness'
import { OfflineNote } from '@/components/OfflineNote'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatBytes, timeAgo } from '@/lib/format'
import { useOnline } from '@/lib/online'
import { cn } from '@/lib/utils'

type FileEntry = Extract<StorageEntry, { kind: 'file' }>

/** One folder of a bucket: sub-folders, files, upload, download and delete. */
export function ObjectBrowser({
  projectRef,
  bucket,
  prefix,
  onOpenFolder,
}: {
  projectRef: string
  bucket: string
  prefix: string
  onOpenFolder: (prefix: string) => void
}) {
  const online = useOnline()
  const objects = useObjects(projectRef, bucket, prefix)
  const upload = useUploadObject(projectRef, bucket)
  const download = useDownloadObject(projectRef, bucket)
  const remove = useDeleteObject(projectRef, bucket)
  const [deleting, setDeleting] = useState<FileEntry | null>(null)
  const inputId = useId()

  async function uploadAll(files: FileList | null) {
    for (const file of Array.from(files ?? [])) {
      try {
        await upload.mutateAsync({ prefix, file })
        toast.success(`Uploaded ${file.name}`)
      } catch (e) {
        toast.error(`${file.name}: ${(e as Error).message}`)
      }
    }
  }

  function save(entry: FileEntry) {
    download.mutate(entry.path, {
      onSuccess: (blob) => {
        // A blob: URL has the app's origin. Typed as the object's own type (HTML, SVG), a browser that
        // ignores `download` and opens it would run the file's scripts next to the saved access token.
        const url = URL.createObjectURL(new Blob([blob], { type: 'application/octet-stream' }))
        const link = document.createElement('a')
        link.href = url
        link.download = entry.name
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 10_000)
      },
      onError: (e) => toast.error(e.message),
    })
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Freshness updatedAt={objects.dataUpdatedAt} isFetching={objects.isFetching} onRefresh={() => void objects.refetch()} />
        <label
          htmlFor={inputId}
          aria-disabled={!online || upload.isPending}
          className={cn(
            'inline-flex h-11 cursor-pointer items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 sm:h-9',
            (!online || upload.isPending) && 'pointer-events-none opacity-50',
          )}
        >
          {upload.isPending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Upload className="size-4" aria-hidden />}
          Upload
        </label>
        <input
          id={inputId}
          type="file"
          multiple
          aria-label="Upload files"
          disabled={!online || upload.isPending}
          className="sr-only"
          onChange={(e) => {
            void uploadAll(e.target.files)
            e.target.value = ''
          }}
        />
      </div>
      <OfflineNote />
      <ErrorNotice error={objects.error} />

      {!objects.data ? (
        !objects.error && <Skeleton className="h-56 w-full rounded-2xl" />
      ) : objects.data.length === 0 ? (
        <p className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-4 py-10 text-center text-muted-foreground">
          <FolderOpen className="size-6" aria-hidden />
          This folder is empty.
        </p>
      ) : (
        <ul aria-label="Objects" className="divide-y overflow-hidden rounded-2xl border bg-card">
          {objects.data.map((entry) =>
            entry.kind === 'folder' ? (
              <li key={entry.path}>
                <button
                  type="button"
                  onClick={() => onOpenFolder(entry.path)}
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-muted/60 sm:px-5"
                >
                  <Folder className="size-5 shrink-0 text-primary" aria-hidden />
                  <span className="truncate font-medium">{entry.name}</span>
                </button>
              </li>
            ) : (
              <li key={entry.path} className="flex items-center gap-3 py-2 pr-2 pl-4 sm:pl-5">
                <FileIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="truncate text-sm font-medium">{entry.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {[entry.size !== undefined && formatBytes(entry.size), entry.updatedAt && timeAgo(Date.parse(entry.updatedAt))]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <Button
                  variant="ghost"
                  size="icon-lg"
                  aria-label={`Download ${entry.name}`}
                  disabled={!online || (download.isPending && download.variables === entry.path)}
                  onClick={() => save(entry)}
                >
                  {download.isPending && download.variables === entry.path ? (
                    <Loader2 className="animate-spin" aria-hidden />
                  ) : (
                    <Download aria-hidden />
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-lg"
                  aria-label={`Delete ${entry.name}`}
                  className="text-destructive"
                  disabled={!online}
                  onClick={() => setDeleting(entry)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </li>
            ),
          )}
        </ul>
      )}
      {objects.data && objects.data.length >= LIST_LIMIT && (
        <p className="text-xs text-muted-foreground">Showing the first {LIST_LIMIT} entries of this folder.</p>
      )}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description="The file is removed from the bucket for good."
        actionLabel="Delete"
        pending={remove.isPending}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.path, {
            onSuccess: () => {
              toast.success(`Deleted ${deleting.name}`)
              setDeleting(null)
            },
            onError: (e) => toast.error(e.message),
          })
        }
      />
    </div>
  )
}
