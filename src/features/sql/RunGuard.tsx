import { useState, type ReactNode } from 'react'
import { AlertTriangle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { isDangerousSql } from '@/lib/guardrails'
import { cn, phoneSheet } from '@/lib/utils'

/**
 * Wraps whatever starts a query. `request(sql)` runs harmless SQL at once; SQL with DROP, DELETE,
 * TRUNCATE or ALTER first opens a sheet that names the project and shows the statement.
 */
export function RunGuard({
  projectName,
  onRun,
  children,
}: {
  projectName: string
  onRun: (sql: string) => void
  children: (request: (sql: string) => void) => ReactNode
}) {
  const [pending, setPending] = useState<string | null>(null)

  function request(sql: string) {
    if (isDangerousSql(sql)) setPending(sql)
    else onRun(sql)
  }

  return (
    <>
      {children(request)}
      <Dialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <DialogContent className={cn(phoneSheet, 'gap-5')}>
          <DialogHeader className="text-left">
            <DialogTitle className="flex items-center gap-2 text-xl tracking-tight">
              <AlertTriangle className="size-5 text-destructive" aria-hidden />
              Run on {projectName}?
            </DialogTitle>
            <DialogDescription className="text-base">
              This SQL can drop, delete, truncate or alter data in <strong className="text-foreground">{projectName}</strong>.
              It runs right away and cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <pre className="max-h-48 overflow-auto rounded-lg border bg-muted/50 p-3 font-mono text-xs whitespace-pre-wrap break-words">
            {pending}
          </pre>
          <DialogFooter className="gap-2 max-sm:flex-col-reverse">
            <Button variant="outline" className="h-11 sm:h-9" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              className="h-11 sm:h-9"
              onClick={() => {
                const sql = pending
                setPending(null)
                if (sql !== null) onRun(sql)
              }}
            >
              Run on {projectName}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
