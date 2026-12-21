import { useEffect, useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight, MailPlus, Search, Users } from 'lucide-react'
import { isBanned, useAuthUsers, type AuthUser } from '@/api/hooks/authUsers'
import { ErrorNotice } from '@/components/ErrorNotice'
import { Freshness } from '@/components/Freshness'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { InviteSheet } from '@/features/auth/InviteSheet'
import { UserSheet, userLabel } from '@/features/auth/UserSheet'
import { ToneBadge } from '@/features/logs/LogDetail'
import { timeAgo } from '@/lib/format'
import { useOnline } from '@/lib/online'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_app/projects/$ref/auth')({
  component: AuthPage,
})

function AuthPage() {
  const { ref } = Route.useParams()
  const online = useOnline()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<AuthUser | null>(null)
  const [inviting, setInviting] = useState(false)
  const users = useAuthUsers(ref, { page, filter })

  // Ask the API once typing pauses.
  useEffect(() => {
    const id = setTimeout(() => {
      setFilter(search.trim())
      setPage(1)
    }, 400)
    return () => clearTimeout(id)
  }, [search])

  return (
    <div className="grid gap-4">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by email"
            aria-label="Search users"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            className="h-11 pl-9 text-base sm:text-sm"
          />
        </div>
        <Button className="h-11" disabled={!online} onClick={() => setInviting(true)}>
          <MailPlus aria-hidden />
          Invite
        </Button>
      </div>

      <Freshness updatedAt={users.dataUpdatedAt} isFetching={users.isFetching} onRefresh={() => void users.refetch()} />
      <ErrorNotice error={users.error} />

      {!users.data ? (
        !users.error && <Skeleton className="h-64 w-full rounded-2xl" />
      ) : users.data.users.length === 0 ? (
        <p className="flex flex-col items-center gap-2 rounded-2xl border border-dashed px-4 py-10 text-center text-muted-foreground">
          <Users className="size-6" aria-hidden />
          {filter ? `No users match “${filter}”.` : page > 1 ? 'No more users.' : 'No users yet.'}
        </p>
      ) : (
        <ul aria-label="Users" className={cn('divide-y overflow-hidden rounded-2xl border bg-card', users.isPlaceholderData && 'opacity-60')}>
          {users.data.users.map((user) => (
            <li key={user.id}>
              <button
                type="button"
                onClick={() => setOpen(user)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60 sm:px-5"
              >
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium">{userLabel(user)}</span>
                    {isBanned(user) && <ToneBadge tone="error">Banned</ToneBadge>}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {user.last_sign_in_at ? `Signed in ${timeAgo(Date.parse(user.last_sign_in_at))}` : 'Never signed in'}
                    {' · '}
                    Joined {timeAgo(Date.parse(user.created_at))}
                  </span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      {users.data && (page > 1 || users.data.hasMore) && (
        <div className="flex items-center justify-between gap-2">
          <Button variant="outline" className="h-11 sm:h-9" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
            <ChevronLeft aria-hidden />
            Previous
          </Button>
          <span className="text-sm text-muted-foreground tabular-nums">Page {page}</span>
          <Button variant="outline" className="h-11 sm:h-9" disabled={!users.data.hasMore} onClick={() => setPage((p) => p + 1)}>
            Next
            <ChevronRight aria-hidden />
          </Button>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Users are read with the project's secret key, which Supadeck keeps in memory only. Neither is saved for offline use.
      </p>

      <UserSheet projectRef={ref} user={open} onOpenChange={(o) => !o && setOpen(null)} />
      <InviteSheet projectRef={ref} open={inviting} onOpenChange={setInviting} />
    </div>
  )
}
