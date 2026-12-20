import { Outlet, createRootRoute } from '@tanstack/react-router'
import { NotFound } from '@/components/NotFound'
import { Toaster } from '@/components/ui/sonner'

export const Route = createRootRoute({
  component: () => (
    <>
      <Outlet />
      <Toaster position="top-center" />
    </>
  ),
  // Addresses outside every layout (e.g. /pocketbase/nope) render here, without the app shell's padding.
  notFoundComponent: () => (
    <main className="mx-auto w-full max-w-2xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-4 sm:pt-10">
      <NotFound />
    </main>
  ),
})
