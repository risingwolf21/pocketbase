import type { ReactNode } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { LayoutGrid, Plus, Settings, WifiOff } from 'lucide-react'
import { overviewSection, projectSections } from '@/app/nav'
import { useOnline } from '@/lib/online'
import { cn } from '@/lib/utils'
import { Wordmark } from './Logo'

const mainNav = [
  { to: '/', label: 'Projects', icon: LayoutGrid, exact: true },
  { to: '/projects/new', label: 'New project', icon: Plus, exact: true },
  { to: '/settings', label: 'Settings', icon: Settings, exact: true },
] as const

export function AppShell({ children }: { children: ReactNode }) {
  const online = useOnline()
  const { ref } = useParams({ strict: false })

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-8 border-r bg-card/50 px-4 py-6 lg:flex">
        <Link to="/" className="px-2">
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="grid gap-1">
          {mainNav.map((item) => (
            <Link key={item.to} to={item.to} activeOptions={{ exact: item.exact }} className={sidebarLink()}>
              <item.icon className="size-4" aria-hidden />
              {item.label}
            </Link>
          ))}
        </nav>
        {ref && (
          <nav aria-label="Project" className="grid gap-1">
            <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">
              Project <span className="font-mono">{ref}</span>
            </p>
            <Link to="/projects/$ref" params={{ ref }} activeOptions={{ exact: true }} className={sidebarLink()}>
              <overviewSection.icon className="size-4" aria-hidden />
              {overviewSection.label}
            </Link>
            {projectSections.map((section) => (
              <Link
                key={section.slug}
                to="/projects/$ref/$section"
                params={{ ref, section: section.slug }}
                className={sidebarLink(!section.ready)}
              >
                <section.icon className="size-4" aria-hidden />
                {section.label}
              </Link>
            ))}
          </nav>
        )}
      </aside>

      <div className="flex min-h-dvh min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-background/85 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-md lg:hidden">
          <Link to="/" className="flex h-14 items-center">
            <Wordmark />
          </Link>
        </header>
        {!online && (
          <div className="flex items-center justify-center gap-2 bg-changing/15 px-4 py-2 text-sm font-medium text-foreground">
            <WifiOff className="size-4" aria-hidden />
            Offline. You are looking at saved data.
          </div>
        )}
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-10 lg:pt-10 lg:pb-16">
          {children}
        </main>
      </div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
      >
        {mainNav.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            activeOptions={{ exact: item.exact }}
            className="group flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground data-[status=active]:text-primary"
          >
            <span className="flex h-7 w-14 items-center justify-center rounded-full transition-colors group-data-[status=active]:bg-accent">
              <item.icon className="size-5" aria-hidden />
            </span>
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  )
}

function sidebarLink(muted = false) {
  return cn(
    'flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium text-foreground/80 transition-colors hover:bg-muted hover:text-foreground',
    'data-[status=active]:bg-accent data-[status=active]:text-accent-foreground',
    muted && 'text-muted-foreground',
  )
}
