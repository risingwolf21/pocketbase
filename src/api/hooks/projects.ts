import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { unwrap } from '../client'
import type { CreateProjectBody, Organization, Project, ProjectStatus, ServiceHealth } from '../types'
import { useApi } from '../useApi'

export const queryKeys = {
  organizations: ['organizations'] as const,
  projects: ['projects'] as const,
  project: (ref: string) => ['projects', ref] as const,
  health: (ref: string) => ['projects', ref, 'health'] as const,
  regions: (org: string) => ['regions', org] as const,
}

export function useOrganizations() {
  const api = useApi()
  return useQuery({
    queryKey: queryKeys.organizations,
    queryFn: () => unwrap(api.GET('/v1/organizations')),
  })
}

export function useProjects() {
  const api = useApi()
  return useQuery({
    queryKey: queryKeys.projects,
    queryFn: () => unwrap(api.GET('/v1/projects')),
  })
}

export type OrgGroup = { org: Organization; projects: Project[] }

const byName = <T extends { name: string }>(a: T, b: T) => a.name.localeCompare(b.name)

/** Organisations with their projects, for the overview screen. */
export function useOverview() {
  const orgs = useOrganizations()
  const projects = useProjects()

  const groups: OrgGroup[] = (orgs.data ?? [])
    .slice()
    .sort(byName)
    .map((org) => ({
      org,
      projects: (projects.data ?? []).filter((p) => p.organization_slug === org.slug).sort(byName),
    }))

  return {
    groups,
    isSuccess: orgs.isSuccess && projects.isSuccess,
    isPending: orgs.isPending || projects.isPending,
    error: orgs.error ?? projects.error,
    dataUpdatedAt: Math.min(orgs.dataUpdatedAt, projects.dataUpdatedAt),
    isFetching: orgs.isFetching || projects.isFetching,
    refetch: () => Promise.all([orgs.refetch(), projects.refetch()]),
  }
}

const HEALTH_SERVICES = ['db', 'auth', 'rest', 'realtime', 'storage'] as const

export type HealthSummary = {
  overall: 'healthy' | 'coming_up' | 'unhealthy'
  unhealthy: ServiceHealth['name'][]
  services: ServiceHealth[]
}

function summarise(services: ServiceHealth[]): HealthSummary {
  const unhealthy = services.filter((s) => s.status === 'UNHEALTHY').map((s) => s.name)
  const comingUp = services.some((s) => s.status === 'COMING_UP')
  return {
    overall: unhealthy.length ? 'unhealthy' : comingUp ? 'coming_up' : 'healthy',
    unhealthy,
    services,
  }
}

/** Service health for one project. Disable it for projects that are not running. */
export function useProjectHealth(ref: string, { enabled = true }: { enabled?: boolean } = {}) {
  const api = useApi()
  return useQuery({
    queryKey: queryKeys.health(ref),
    enabled,
    staleTime: 60_000,
    queryFn: async () =>
      summarise(
        await unwrap(
          api.GET('/v1/projects/{ref}/health', {
            params: { path: { ref }, query: { services: HEALTH_SERVICES.join(',') } },
          }),
        ),
      ),
  })
}

/** Statuses that change on their own; the project is polled gently while in one. */
export const TRANSITIONAL_STATUSES: ProjectStatus[] = [
  'COMING_UP',
  'GOING_DOWN',
  'PAUSING',
  'RESTORING',
  'RESTARTING',
  'UPGRADING',
  'RESIZING',
  'PROMOTING',
  'RIGHTSIZING',
]

export function useProject(ref: string) {
  const api = useApi()
  return useQuery({
    queryKey: queryKeys.project(ref),
    queryFn: () => unwrap(api.GET('/v1/projects/{ref}', { params: { path: { ref } } })),
    refetchInterval: (query) =>
      query.state.data && TRANSITIONAL_STATUSES.includes(query.state.data.status) ? 10_000 : false,
  })
}

export type ProjectAction = 'pause' | 'restore' | 'restart'

export function useProjectAction(ref: string) {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (action: ProjectAction) => {
      const options = { params: { path: { ref } }, parseAs: 'text' } as const
      if (action === 'pause') await unwrap(api.POST('/v1/projects/{ref}/pause', options))
      else if (action === 'restore') await unwrap(api.POST('/v1/projects/{ref}/restore', options))
      else await unwrap(api.POST('/v1/projects/{ref}/restart', options))
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.project(ref) }),
        // The overview list shows status too.
        queryClient.invalidateQueries({ queryKey: queryKeys.projects, exact: true }),
      ]),
  })
}

export function useDeleteProject() {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (ref: string) => unwrap(api.DELETE('/v1/projects/{ref}', { params: { path: { ref } } })),
    onSuccess: (_data, ref) => {
      queryClient.setQueryData<Project[]>(queryKeys.projects, (list) => list?.filter((p) => p.ref !== ref))
      queryClient.removeQueries({ queryKey: queryKeys.project(ref) })
    },
  })
}

export function useCreateProject() {
  const api = useApi()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateProjectBody) => unwrap(api.POST('/v1/projects', { body })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.projects, exact: true }),
  })
}

export function useAvailableRegions(organizationSlug: string | undefined) {
  const api = useApi()
  return useQuery({
    queryKey: queryKeys.regions(organizationSlug ?? ''),
    enabled: Boolean(organizationSlug),
    staleTime: 10 * 60_000,
    queryFn: () =>
      unwrap(
        api.GET('/v1/projects/available-regions', {
          params: { query: { organization_slug: organizationSlug! } },
        }),
      ),
  })
}
