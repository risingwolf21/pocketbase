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
  /** URL segment under /projects/$ref/, served by src/routes/_app/projects/$ref/<slug>.tsx. */
  slug: string
  label: string
  icon: LucideIcon
}

/** Per-project sections, in nav order. */
export const projectSections = [
  { slug: 'sql', label: 'SQL', icon: Terminal },
  { slug: 'tables', label: 'Tables', icon: Table2 },
  { slug: 'logs', label: 'Logs', icon: ScrollText },
  { slug: 'advisors', label: 'Advisors', icon: ShieldCheck },
  { slug: 'functions', label: 'Functions', icon: Zap },
  { slug: 'auth', label: 'Auth', icon: Users },
  { slug: 'storage', label: 'Storage', icon: HardDrive },
  { slug: 'branches', label: 'Branches', icon: GitBranch },
  { slug: 'usage', label: 'Usage', icon: Gauge },
] as const satisfies ProjectSection[]

export type SectionSlug = (typeof projectSections)[number]['slug']

/** The route path of a section, typed so links to it are checked against the route tree. */
export function sectionPath(slug: SectionSlug) {
  return `/projects/$ref/${slug}` as const
}

export const overviewSection = { label: 'Overview', icon: Activity }

