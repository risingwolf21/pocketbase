import { useState, type ReactNode } from 'react'
import { Ban, Loader2, ShieldCheck, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { isBanned, useBanUser, useDeleteUser, type AuthUser } from '@/api/hooks/authUsers'
import { CopyButton } from '@/components/CopyButton'
import { OfflineNote } from '@/components/OfflineNote'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ConfirmByName } from '@/features/projects/ConfirmByName'
import { ToneBadge } from '@/features/logs/LogDetail'
import { useOnline } from '@/lib/online'

/** What to call a user: email, else phone, else (anonymous users) the id. */
export function userLabel(user: AuthUser): string {
  return user.email || user.phone || user.id
}

function when(value: string | null | undefined) {
  return value ? new Date(value).toLocaleString() : 'Never'
}

/** One user's details with ban/unban and delete. */
export function UserSheet({
  projectRef,
  user,
  onOpenChange,
}: {
  projectRef: string
  user: AuthUser | null
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Sheet open={user !== null} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[85dvh] w-full max-w-2xl gap-0 rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
      >
        {user && <UserDetail projectRef={projectRef} user={user} onClose={() => onOpenChange(false)} />}
      </SheetContent>
    </Sheet>
  )
}

function UserDetail({ projectRef, user, onClose }: { projectRef: string; user: AuthUser; onClose: () => void }) {
  const online = useOnline()
  const ban = useBanUser(projectRef)
  const remove = useDeleteUser(projectRef)
  const [confirming, setConfirming] = useState(false)
  // The list passes a snapshot; follow the ban state the API sends back.
  const [bannedUntil, setBannedUntil] = useState(user.banned_until ?? null)
  const banned = isBanned({ banned_until: bannedUntil })
  const label = userLabel(user)
  const provider = typeof user.app_metadata.provider === 'string' ? user.app_metadata.provider : undefined

  const rows: [string, ReactNode][] = [
    ['User ID', <span key="id" className="font-mono text-xs">{user.id}</span>],
    ...(user.phone && user.email ? [['Phone', user.phone] as [string, ReactNode]] : []),
    ...(provider ? [['Provider', provider] as [string, ReactNode]] : []),
    ['Created', when(user.created_at)],
    ['Last sign-in', when(user.last_sign_in_at)],
    ...(user.email ? [['Email confirmed', when(user.email_confirmed_at)] as [string, ReactNode]] : []),
    ...(banned ? [['Banned until', when(bannedUntil)] as [string, ReactNode]] : []),
  ]
  const json = JSON.stringify({ app_metadata: user.app_metadata, user_metadata: user.user_metadata }, null, 2)

  return (
    <>
      <SheetHeader>
        <SheetTitle className="flex flex-wrap items-center gap-2 text-xl tracking-tight break-all">
          {label}
          {banned && <ToneBadge tone="error">Banned</ToneBadge>}
          {user.is_anonymous && <ToneBadge tone="neutral">anonymous</ToneBadge>}
        </SheetTitle>
        <SheetDescription>Auth user</SheetDescription>
      </SheetHeader>
      <div className="grid min-h-0 gap-5 overflow-y-auto px-4 pb-4">
        <dl className="divide-y rounded-2xl border bg-card">
          {rows.map(([name, value]) => (
            <div key={name} className="flex items-center justify-between gap-4 px-4 py-2.5">
              <dt className="text-sm text-muted-foreground">{name}</dt>
              <dd className="min-w-0 text-right text-sm font-medium break-all">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="grid gap-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Metadata</h3>
            <CopyButton text={json} label="Copy JSON" />
          </div>
          <pre className="overflow-x-auto rounded-xl border bg-muted/50 p-3 font-mono text-xs leading-relaxed">{json}</pre>
        </div>
        <OfflineNote />
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            className="h-11 sm:h-9"
            disabled={!online || ban.isPending}
            onClick={() =>
              ban.mutate(
                { id: user.id, ban: !banned },
                {
                  onSuccess: (updated) => {
                    setBannedUntil(updated?.banned_until ?? null)
                    toast.success(banned ? `Unbanned ${label}` : `Banned ${label}`)
                  },
                  onError: (e) => toast.error(e.message),
                },
              )
            }
          >
            {ban.isPending ? <Loader2 className="animate-spin" aria-hidden /> : banned ? <ShieldCheck aria-hidden /> : <Ban aria-hidden />}
            {banned ? 'Unban user' : 'Ban user'}
          </Button>
          <Button variant="outline" className="h-11 text-destructive sm:h-9" disabled={!online} onClick={() => setConfirming(true)}>
            <Trash2 aria-hidden />
            Delete user
          </Button>
        </div>
      </div>
      <ConfirmByName
        open={confirming}
        onOpenChange={setConfirming}
        name={label}
        title={`Delete ${label}?`}
        description="The user and their sessions are removed for good. Rows in your tables that point to them are not touched."
        actionLabel="Delete"
        pending={remove.isPending}
        onConfirm={() =>
          remove.mutate(user.id, {
            onSuccess: () => {
              toast.success(`Deleted ${label}`)
              setConfirming(false)
              onClose()
            },
            onError: (e) => toast.error(e.message),
          })
        }
      />
    </>
  )
}
