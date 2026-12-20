import { useState, type FormEvent } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, Eye, EyeOff, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { useAvailableRegions, useCreateProject, useOrganizations } from '@/api/hooks/projects'
import type { CreateProjectBody, InstanceSize, Regions } from '@/api/types'
import { ErrorNotice } from '@/components/ErrorNotice'
import { OfflineNote } from '@/components/OfflineNote'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from '@/components/ui/native-select'
import { useOnline } from '@/lib/online'
import { generatePassword } from '@/lib/password'

export const Route = createFileRoute('/_app/projects/new')({
  validateSearch: (search: Record<string, unknown>): { org?: string } =>
    typeof search.org === 'string' ? { org: search.org } : {},
  component: NewProjectPage,
})

const SIZES: { value: InstanceSize; label: string }[] = [
  { value: 'nano', label: 'Nano' },
  { value: 'micro', label: 'Micro' },
  { value: 'small', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'large', label: 'Large' },
  { value: 'xlarge', label: 'XL' },
  { value: '2xlarge', label: '2XL' },
  { value: '4xlarge', label: '4XL' },
]

type RegionSelection = NonNullable<CreateProjectBody['region_selection']>

function encodeRegion(r: RegionSelection) {
  return `${r.type}:${r.code}`
}

function decodeRegion(value: string, regions: Regions | undefined): RegionSelection | undefined {
  if (!regions) return undefined
  return [...regions.all.smartGroup, ...regions.all.specific].find((r) => encodeRegion(r) === value)
}

function NewProjectPage() {
  const search = Route.useSearch()
  const navigate = useNavigate()
  const online = useOnline()
  const orgs = useOrganizations()
  const create = useCreateProject()

  const [org, setOrg] = useState(search.org ?? '')
  const orgSlug = org || orgs.data?.[0]?.slug || ''
  const regions = useAvailableRegions(orgSlug || undefined)

  const [name, setName] = useState('')
  const [region, setRegion] = useState('')
  const [size, setSize] = useState<InstanceSize | ''>('')
  const [password, setPassword] = useState(() => generatePassword())
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const recommended = regions.data ? encodeRegion(regions.data.recommendations.smartGroup) : ''
  const regionValue = region || recommended

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)
    const regionSelection = decodeRegion(regionValue, regions.data)
    if (!orgSlug) return setFormError('Choose an organisation.')
    if (!name.trim()) return setFormError('Give the project a name.')
    if (!regionSelection) return setFormError('Choose a region.')
    if (password.length < 12) return setFormError('Use a database password of at least 12 characters.')

    create.mutate(
      {
        organization_slug: orgSlug,
        name: name.trim(),
        db_pass: password,
        region_selection: regionSelection,
        ...(size ? { desired_instance_size: size } : {}),
      },
      {
        onSuccess: (project) => {
          toast.success(`Creating ${project.name}`)
          void navigate({ to: '/projects/$ref', params: { ref: project.ref } })
        },
      },
    )
  }

  return (
    <div className="grid gap-8">
      <div className="grid gap-3">
        <Link
          to="/"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Projects
        </Link>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">New project</h1>
      </div>

      <ErrorNotice error={orgs.error} />

      <form onSubmit={onSubmit} className="grid gap-6" noValidate>
        <Field id="org" label="Organisation">
          <NativeSelect id="org" className="h-11 text-base" value={orgSlug} onChange={(e) => {
              setOrg(e.target.value)
              // Regions differ per organisation; fall back to the new one's recommendation.
              setRegion('')
            }}>
            {orgs.data?.map((o) => (
              <NativeSelectOption key={o.slug} value={o.slug}>
                {o.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>

        <Field id="name" label="Project name">
          <Input
            id="name"
            className="h-11 text-base"
            autoComplete="off"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. shop-staging"
          />
        </Field>

        <Field id="region" label="Region" help={regions.error ? undefined : 'Pick a smart group to let Supabase choose the best region in it.'}>
          <NativeSelect
            id="region"
            className="h-11 text-base"
            value={regionValue}
            disabled={!regions.data}
            onChange={(e) => setRegion(e.target.value)}
          >
            {!regions.data && <NativeSelectOption value="">Loading regions…</NativeSelectOption>}
            {regions.data && (
              <>
                <NativeSelectOptGroup label="Smart groups">
                  {regions.data.all.smartGroup.map((g) => (
                    <NativeSelectOption key={g.code} value={encodeRegion(g)}>
                      {g.name}
                      {encodeRegion(g) === recommended ? ' (recommended)' : ''}
                    </NativeSelectOption>
                  ))}
                </NativeSelectOptGroup>
                <NativeSelectOptGroup label="Specific regions">
                  {regions.data.all.specific.map((r) => (
                    <NativeSelectOption key={r.code} value={encodeRegion(r)} disabled={r.status === 'capacity'}>
                      {r.name} ({r.code}){r.status === 'capacity' ? ', at capacity' : ''}
                    </NativeSelectOption>
                  ))}
                </NativeSelectOptGroup>
              </>
            )}
          </NativeSelect>
          <ErrorNotice error={regions.error} />
        </Field>

        <Field
          id="size"
          label="Compute size"
          help="Larger sizes need a paid plan. The smallest size your plan allows is used by default."
        >
          <NativeSelect
            id="size"
            className="h-11 text-base"
            value={size}
            onChange={(e) => setSize(e.target.value as InstanceSize | '')}
          >
            <NativeSelectOption value="">Smallest available</NativeSelectOption>
            {SIZES.map((s) => (
              <NativeSelectOption key={s.value} value={s.value}>
                {s.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>

        <Field id="db-pass" label="Database password" help="Save it in your password manager. Supabase will not show it again.">
          <div className="flex gap-2">
            <Input
              id="db-pass"
              type={showPassword ? 'text' : 'password'}
              className="h-11 font-mono text-base"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button
              type="button"
              variant="outline"
              size="icon-lg"
              className="size-11"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-lg"
              className="size-11"
              onClick={() => {
                setPassword(generatePassword())
                setShowPassword(true)
              }}
              aria-label="Generate a new password"
            >
              <RefreshCw />
            </Button>
          </div>
        </Field>

        {formError && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {formError}
          </p>
        )}
        <ErrorNotice error={create.error} />
        <OfflineNote />

        <Button type="submit" size="lg" className="h-12 text-base" disabled={!online || create.isPending}>
          {create.isPending && <Loader2 className="animate-spin" aria-hidden />}
          Create project
        </Button>
      </form>
    </div>
  )
}

function Field({
  id,
  label,
  help,
  children,
}: {
  id: string
  label: string
  help?: string
  children: React.ReactNode
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {help && <p className="text-sm text-muted-foreground">{help}</p>}
    </div>
  )
}
