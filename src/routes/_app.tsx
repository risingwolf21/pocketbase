import { Navigate, Outlet, createFileRoute, redirect } from '@tanstack/react-router'
import { AppShell } from '@/components/AppShell'
import { getSettings, useSettings } from '@/lib/settings'

export const Route = createFileRoute('/_app')({
  beforeLoad: () => {
    if (!getSettings().token) throw redirect({ to: '/setup' })
  },
  component: AppLayout,
})

function AppLayout() {
  const { token } = useSettings()
  // A 401 anywhere forgets the token; this sends the user back to setup.
  if (!token) return <Navigate to="/setup" />
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  )
}
