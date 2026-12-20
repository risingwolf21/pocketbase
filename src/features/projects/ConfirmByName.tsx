import { useId, useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { nameConfirmed } from '@/lib/guardrails'
import { cn, phoneSheet } from '@/lib/utils'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  name: string
  title: string
  description: string
  actionLabel: string
  onConfirm: () => void
  pending?: boolean
  destructive?: boolean
}

/** A dialog that only allows its action once the project name has been typed. */
export function ConfirmByName({
  open,
  onOpenChange,
  name,
  title,
  description,
  actionLabel,
  onConfirm,
  pending = false,
  destructive = true,
}: Props) {
  const [typed, setTyped] = useState('')
  const inputId = useId()
  const ok = nameConfirmed(typed, name)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (ok && !pending) onConfirm()
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setTyped('')
        onOpenChange(next)
      }}
    >
      <DialogContent className={cn(phoneSheet, 'gap-5')}>
        <DialogHeader className="text-left">
          <DialogTitle className="text-xl tracking-tight">{title}</DialogTitle>
          <DialogDescription className="text-base">{description}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-5">
          <div className="grid gap-2">
            <Label htmlFor={inputId} className="font-normal text-muted-foreground">
              Type <span className="font-mono font-medium text-foreground">{name}</span> to confirm
            </Label>
            <Input
              id={inputId}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="h-11 font-mono text-base"
            />
          </div>
          <DialogFooter className="gap-2 max-sm:flex-col-reverse">
            <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant={destructive ? 'destructive' : 'default'}
              className="h-11 sm:h-9"
              disabled={!ok || pending}
            >
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              {actionLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
