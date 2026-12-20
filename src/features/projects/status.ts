import type { ProjectStatus } from '@/api/types'

export type StatusTone = 'live' | 'changing' | 'stopped' | 'failed'

const STATUS: Record<ProjectStatus, { label: string; tone: StatusTone }> = {
  ACTIVE_HEALTHY: { label: 'Live', tone: 'live' },
  ACTIVE_UNHEALTHY: { label: 'Unhealthy', tone: 'failed' },
  COMING_UP: { label: 'Starting', tone: 'changing' },
  GOING_DOWN: { label: 'Stopping', tone: 'changing' },
  INACTIVE: { label: 'Paused', tone: 'stopped' },
  INIT_FAILED: { label: 'Setup failed', tone: 'failed' },
  REMOVED: { label: 'Removed', tone: 'stopped' },
  RESTORING: { label: 'Restoring', tone: 'changing' },
  UPGRADING: { label: 'Upgrading', tone: 'changing' },
  PAUSING: { label: 'Pausing', tone: 'changing' },
  RESTORE_FAILED: { label: 'Restore failed', tone: 'failed' },
  RESTARTING: { label: 'Restarting', tone: 'changing' },
  PAUSE_FAILED: { label: 'Pause failed', tone: 'failed' },
  RESIZING: { label: 'Resizing', tone: 'changing' },
  PROMOTING: { label: 'Promoting', tone: 'changing' },
  RIGHTSIZING: { label: 'Resizing', tone: 'changing' },
  UNKNOWN: { label: 'Unknown', tone: 'stopped' },
}

export function projectStatus(status: ProjectStatus) {
  return STATUS[status] ?? { label: status, tone: 'stopped' as const }
}

export function isRunning(status: ProjectStatus) {
  return status === 'ACTIVE_HEALTHY' || status === 'ACTIVE_UNHEALTHY'
}
