import {
  Activity,
  Gauge,
  GitBranch,
  HardDrive,
  ScrollText,
  ShieldCheck,
  Table2,
  Terminal,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react'

export type ProjectSection = {
  /** URL segment under /projects/$ref/. A slice adds src/routes/_app/projects/$ref/<slug>.tsx and sets ready. */
  slug: string
  label: string
  icon: LucideIcon
  /** False shows the "coming soon" placeholder from $section.tsx. */
  ready: boolean
}

/** Per-project sections, in nav order. Later slices flip `ready` when their route file lands. */
export const projectSections: ProjectSection[] = [
  { slug: 'sql', label: 'SQL', icon: Terminal, ready: false },
  { slug: 'tables', label: 'Tables', icon: Table2, ready: false },
  { slug: 'logs', label: 'Logs', icon: ScrollText, ready: false },
  { slug: 'advisors', label: 'Advisors', icon: ShieldCheck, ready: false },
  { slug: 'functions', label: 'Functions', icon: Zap, ready: false },
  { slug: 'auth', label: 'Auth', icon: Users, ready: false },
  { slug: 'storage', label: 'Storage', icon: HardDrive, ready: false },
  { slug: 'branches', label: 'Branches', icon: GitBranch, ready: false },
  { slug: 'usage', label: 'Usage', icon: Gauge, ready: false },
]

export const overviewSection = { label: 'Overview', icon: Activity }

export function findSection(slug: string) {
  return projectSections.find((s) => s.slug === slug)
}
