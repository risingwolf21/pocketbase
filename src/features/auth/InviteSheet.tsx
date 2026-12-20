import { useId, useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useInviteUser } from '@/api/hooks/authUsers'
import { ErrorNotice } from '@/components/ErrorNotice'
import { OfflineNote } from '@/components/OfflineNote'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useOnline } from '@/lib/online'

/** Sends the project's invite email to a new user. */
export function InviteSheet({ projectRef, open, onOpenChange }: { projectRef: string; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="mx-auto max-h-[85dvh] w-full max-w-2xl gap-0 rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <SheetHeader>
          <SheetTitle className="text-xl tracking-tight">Invite a user</SheetTitle>
          <SheetDescription>They get the project's invite email with a link to set up their account.</SheetDescription>
        </SheetHeader>
        {open && <InviteForm projectRef={projectRef} onDone={() => onOpenChange(false)} />}
      </SheetContent>
    </Sheet>
  )
}

function InviteForm({ projectRef, onDone }: { projectRef: string; onDone: () => void }) {
  const online = useOnline()
  const invite = useInviteUser(projectRef)
  const [email, setEmail] = useState('')
  const id = useId()

  function submit(event: FormEvent) {
    event.preventDefault()
    const value = email.trim()
    if (!value) return
    invite.mutate(value, {
      onSuccess: () => {
        toast.success(`Invited ${value}`)
        onDone()
      },
    })
  }

  return (
    <form onSubmit={submit} className="grid gap-4 px-4 pb-4">
      <div className="grid gap-2">
        <Label htmlFor={id}>Email</Label>
        <Input
          id={id}
          type="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          required
          className="h-11 text-base sm:text-sm"
        />
      </div>
      <ErrorNotice error={invite.error} />
      <OfflineNote />
      <Button type="submit" className="h-11" disabled={!online || invite.isPending || !email.trim()}>
        {invite.isPending && <Loader2 className="animate-spin" aria-hidden />}
        Send invite
      </Button>
    </form>
  )
}
