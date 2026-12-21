import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { toast } from 'sonner'
import { LogoMark } from '@/components/Logo'
import { TokenSetupForm } from '@/features/setup/TokenSetupForm'
import { getSettings } from '@/lib/settings'

export const Route = createFileRoute('/setup')({
  beforeLoad: () => {
    if (getSettings().token) throw redirect({ to: '/' })
  },
  component: SetupPage,
})

function SetupPage() {
  const navigate = useNavigate()
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 pt-[calc(2rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))]">
      <LogoMark className="size-12" />
      <h1 className="mt-8 text-4xl leading-[1.05] font-bold tracking-tight text-balance">
        Your Supabase projects, in your pocket.
      </h1>
      <p className="mt-4 text-lg text-muted-foreground text-pretty">
        Paste a personal access token to see your organisations and projects, check their health and pause,
        restore or restart them.
      </p>
      <div className="mt-10">
        <TokenSetupForm
          onSaved={({ organizations }) => {
            toast.success(`Connected: ${organizations} ${organizations === 1 ? 'organisation' : 'organisations'}`)
            void navigate({ to: '/' })
          }}
        />
      </div>
    </main>
  )
}
