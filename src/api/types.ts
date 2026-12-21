import type { components } from './schema'

type Schemas = components['schemas']

export type Organization = Schemas['OrganizationResponseV1_Output']
export type Project = Schemas['V1ProjectWithDatabaseResponse_Output']
export type ProjectStatus = Project['status']
export type ServiceHealth = Schemas['V1ServiceHealthResponse_Output']
export type Regions = Schemas['RegionsInfoV1_Output']
export type CreateProjectBody = Pick<
  Schemas['V1CreateProjectBody'],
  'organization_slug' | 'name' | 'db_pass' | 'region_selection' | 'desired_instance_size'
>
export type InstanceSize = NonNullable<CreateProjectBody['desired_instance_size']>
export type Profile = Schemas['V1ProfileResponse_Output']
export type Lint = Schemas['V1ProjectAdvisorsResponse_Output']['lints'][number]
export type LintLevel = Lint['level']
export type ApiKey = Schemas['ApiKeyResponse_Output']
export type EdgeFunction = Schemas['FunctionResponse_Output']
export type Bucket = Schemas['V1StorageBucketResponse_Output']
export type Branch = Schemas['BranchResponse_Output']
export type Migration = Schemas['V1ListMigrationsResponse_Output'][number]
export type MigrationDetail = Schemas['V1GetMigrationResponse_Output']
export type Backups = Schemas['V1BackupsResponse_Output']
export type Backup = Backups['backups'][number]
export type DiskUtil = Schemas['DiskUtilMetricsResponse_Output']
export type Disk = Schemas['DiskResponse_Output']
