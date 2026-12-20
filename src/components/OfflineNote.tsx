import { WifiOff } from 'lucide-react'
import { useOnline } from '@/lib/online'

/** Shown next to actions: explains why they are disabled. */
export function OfflineNote() {
  const online = useOnline()
  if (online) return null
  return (
    <p className="flex items-center gap-2 text-sm text-changing">
      <WifiOff className="size-4" aria-hidden />
      You are offline. Changes are turned off until you reconnect.
    </p>
  )
}
