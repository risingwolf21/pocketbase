import { expect, test, type Page } from '@playwright/test'

const API = 'https://api.supabase.com'

const project = {
  id: 'abcdefghijklmnopqrst',
  ref: 'abcdefghijklmnopqrst',
  organization_id: 'acme',
  organization_slug: 'acme',
  name: 'billing-prod',
  region: 'eu-central-1',
  created_at: '2026-03-01T10:00:00Z',
  status: 'ACTIVE_HEALTHY',
  database: { host: 'db.abcdefghijklmnopqrst.supabase.co', version: '17.4', postgres_engine: '17', release_channel: 'ga' },
}

const branchBase = {
  parent_project_ref: project.ref,
  is_default: false,
  persistent: false,
  status: 'MIGRATIONS_PASSED',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  with_data: false,
}

async function mockApi(page: Page) {
  await page.route(`${API}/v1/**`, async (route) => {
    const url = new URL(route.request().url())
    if (route.request().headers()['authorization'] !== 'Bearer sbp_smoke') {
      return route.fulfill({ status: 401 })
    }
    const json = (body: unknown) => route.fulfill({ json: body })
    switch (url.pathname) {
      case '/v1/profile':
        return json({ gotrue_id: 'u1', primary_email: 'me@example.com', username: 'me' })
      case '/v1/organizations':
        return json([{ id: 'acme', slug: 'acme', name: 'Acme' }])
      case '/v1/projects':
        return json([project])
      case `/v1/projects/${project.ref}`:
        return json(project)
      case `/v1/projects/${project.ref}/health`:
        return json(
          ['db', 'auth', 'rest', 'realtime', 'storage'].map((name) => ({ name, healthy: true, status: 'ACTIVE_HEALTHY' })),
        )
      case `/v1/projects/${project.ref}/database/query`: {
        const { query } = route.request().postDataJSON() as { query: string }
        if (query.includes('from pg_namespace')) return route.fulfill({ status: 201, json: [{ name: 'public' }, { name: 'auth' }] })
        if (query.includes('from pg_class')) return route.fulfill({ status: 201, json: [{ name: 'orders', kind: 'r', estimate: 2 }] })
        if (query.includes('from pg_attribute'))
          return route.fulfill({
            status: 201,
            json: [
              { name: 'id', type: 'bigint', not_null: true, has_default: true, identity: 'd', generated: '', primary_key: true },
              { name: 'total', type: 'numeric', not_null: false, has_default: false, identity: '', generated: '', primary_key: false },
            ],
          })
        if (query.startsWith('select "id"::text'))
          return route.fulfill({ status: 201, json: [{ id: '1', total: '9.50' }, { id: '2', total: null }] })
        return route.fulfill({ status: 201, json: [{ answer: 42 }] })
      }
      case `/v1/projects/${project.ref}/analytics/endpoints/logs`:
        return json({
          result: [
            {
              id: 'log-1',
              timestamp: new Date(Date.now() - 60_000).toISOString().replace('Z', ''),
              event_message: 'GET /rest/v1/orders 500',
              severity_text: '',
              log_attributes: { 'request.method': 'GET', 'response.status_code': '500' },
            },
          ],
        })
      case `/v1/projects/${project.ref}/advisors/security`:
        return json({
          lints: [
            {
              name: 'rls_disabled_in_public',
              title: 'RLS Disabled in Public',
              level: 'ERROR',
              facing: 'EXTERNAL',
              categories: ['SECURITY'],
              description: 'Detects tables in the public schema without row level security.',
              detail: 'Table `public.orders` is public, but RLS has not been enabled.',
              remediation: 'https://supabase.com/docs/guides/database/database-linter?lint=0013_rls_disabled_in_public',
              metadata: { schema: 'public', name: 'orders', type: 'table' },
              cache_key: 'rls_disabled_in_public_public_orders',
            },
          ],
        })
      case `/v1/projects/${project.ref}/advisors/performance`:
        return json({ lints: [] })
      case `/v1/projects/${project.ref}/functions`:
        return json([
          {
            id: 'fn-1',
            slug: 'send-email',
            name: 'send-email',
            status: 'ACTIVE',
            version: 3,
            created_at: Date.now() - 86_400_000,
            updated_at: Date.now() - 3_600_000,
            verify_jwt: true,
          },
        ])
      case `/v1/projects/${project.ref}/functions/send-email/body`:
        return route.fulfill({ contentType: 'text/plain', body: 'Deno.serve(() => new Response("sent"))' })
      case `/v1/projects/${project.ref}/branches`:
        return json([
          { ...branchBase, id: 'b-main', name: 'main', project_ref: project.ref, is_default: true, persistent: true },
          { ...branchBase, id: 'b-feat', name: 'feature-x', project_ref: 'featurerefxxxxxxxxxx', git_branch: 'feature/x' },
        ])
      case '/v1/branches/featurerefxxxxxxxxxx/diff':
        return route.fulfill({ contentType: 'text/plain', body: 'alter table public.orders add column note text;' })
      case `/v1/projects/${project.ref}/database/backups`:
        return json({
          region: 'eu-central-1',
          walg_enabled: true,
          pitr_enabled: false,
          backups: [{ id: 1, is_physical_backup: true, status: 'COMPLETED', inserted_at: '2026-12-19T02:00:00Z' }],
          physical_backup_data: {},
        })
      case `/v1/projects/${project.ref}/analytics/endpoints/usage.api-counts`:
        return json({
          result: [0, 1, 2, 3].map((i) => ({
            timestamp: new Date(Date.now() - (3 - i) * 3_600_000).toISOString(),
            total_rest_requests: 100 * (i + 1),
            total_auth_requests: 10,
            total_storage_requests: 0,
            total_realtime_requests: 0,
          })),
        })
      case `/v1/projects/${project.ref}/analytics/endpoints/usage.api-requests-count`:
        return json({ result: [{ count: 12_900 }] })
      case `/v1/projects/${project.ref}/config/disk/util`:
        return json({
          timestamp: new Date().toISOString(),
          metrics: { fs_size_bytes: 8 * 1024 ** 3, fs_used_bytes: 2 * 1024 ** 3, fs_avail_bytes: 6 * 1024 ** 3 },
        })
      case `/v1/projects/${project.ref}/config/disk`:
        return json({ attributes: { type: 'gp3', size_gb: 8, iops: 3000, throughput_mibps: 125 } })
      default:
        return route.fulfill({ status: 404, json: { message: 'not mocked' } })
    }
  })
}

test('connect a token, see the project and guard pausing it', async ({ page }) => {
  await mockApi(page)
  await page.goto('./')

  await expect(page).toHaveURL(/\/pocketbase\/setup$/)
  await page.getByLabel('Access token').fill('sbp_smoke')
  await page.getByRole('button', { name: 'Connect' }).click()

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('1 project: 1 live.')
  await expect(page.getByText('All services healthy')).toBeVisible()

  await page.getByRole('link', { name: /billing-prod/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('billing-prod')

  await page.getByRole('button', { name: 'Pause project' }).click()
  const dialog = page.getByRole('dialog')
  const confirm = dialog.getByRole('button', { name: 'Pause project' })
  await expect(confirm).toBeDisabled()
  await dialog.getByLabel(/to confirm/).fill('billing-prod')
  await expect(confirm).toBeEnabled()
})

test('an unknown project section says the page is not found', async ({ page }) => {
  await mockApi(page)
  await page.addInitScript(() => localStorage.setItem('supadeck.token', 'sbp_smoke'))
  await page.goto(`./projects/${project.ref}/nope`)
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
})

test('an unknown top-level address says the page is not found', async ({ page }) => {
  await mockApi(page)
  await page.addInitScript(() => localStorage.setItem('supadeck.token', 'sbp_smoke'))
  await page.goto('./nope/deeper')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to projects' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('1 project: 1 live.')
})

test('a deep link with search params opens the backups tab', async ({ page }) => {
  await mockApi(page)
  await page.addInitScript(() => localStorage.setItem('supadeck.token', 'sbp_smoke'))
  await page.goto(`./projects/${project.ref}/branches?tab=backups`)
  await expect(page.getByRole('list', { name: 'Backups' })).toBeVisible()
})

test('run SQL, and confirm before running a destructive statement', async ({ page }) => {
  await mockApi(page)
  await page.addInitScript(() => localStorage.setItem('supadeck.token', 'sbp_smoke'))
  await page.goto(`./projects/${project.ref}/sql`)

  const editor = page.getByRole('textbox', { name: 'SQL query' })
  await editor.click()
  await page.keyboard.type('select 42 as answer')
  await page.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(page.getByText('1 row')).toBeVisible()
  await expect(page.getByRole('cell', { name: '42' })).toBeVisible()

  // Replace the text with CodeMirror's own select-all, then insert the new text in one input event.
  // Not fill(): it selects through the DOM and inserts straight away, and CodeMirror only learns of a DOM
  // selection on the next selectionchange event, so the insert sometimes landed at the old cursor and the
  // text was appended ("select 42 as answerdrop table orders", which is not a DROP statement and runs
  // without the guard). Not keyboard.type() either: per-key input into the Android-flavoured editor
  // (Pixel 7 user agent) can reorder characters.
  await editor.press('ControlOrMeta+a')
  await page.keyboard.insertText('drop table orders')
  await expect(editor).toHaveText('drop table orders')
  await page.getByRole('button', { name: 'Run', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('billing-prod')
  await expect(dialog).toContainText('drop table orders')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
})

test('browse a table', async ({ page }) => {
  await mockApi(page)
  await page.addInitScript(() => localStorage.setItem('supadeck.token', 'sbp_smoke'))
  await page.goto(`./projects/${project.ref}/tables`)
  await page.getByRole('link', { name: /orders/ }).click()
  await expect(page.getByRole('heading', { name: 'orders' })).toBeVisible()
  await expect(page.getByText('9.50')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Insert row' })).toBeVisible()
})

test('read the logs and open an entry', async ({ page }) => {
  await mockApi(page)
  await page.addInitScript(() => localStorage.setItem('supadeck.token', 'sbp_smoke'))
  await page.goto(`./projects/${project.ref}/logs`)
  await page.getByRole('button', { name: /GET \/rest\/v1\/orders 500/ }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toContainText('Log entry')
  await expect(sheet).toContainText('"response.status_code": "500"')
})

test('see advisor findings with a fix', async ({ page }) => {
  await mockApi(page)
  await page.addInitScript(() => localStorage.setItem('supadeck.token', 'sbp_smoke'))
  await page.goto(`./projects/${project.ref}`)
  await expect(page.getByRole('link', { name: /Advisors.*1 error/ })).toBeVisible()
  await page.getByRole('link', { name: /Advisors.*1 error/ }).click()
  await expect(page.getByRole('heading', { name: 'RLS Disabled in Public' })).toBeVisible()
  await expect(page.getByText('alter table "public"."orders" enable row level security;')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Copy SQL' })).toBeVisible()
})

test('open an edge function and read its source', async ({ page }) => {
  await mockApi(page)
  await page.addInitScript(() => localStorage.setItem('supadeck.token', 'sbp_smoke'))
  await page.goto(`./projects/${project.ref}/functions`)
  await page.getByRole('button', { name: /send-email/ }).click()
  await expect(page.getByRole('heading', { name: 'send-email' })).toBeVisible()
  await expect(page.getByText('Deno.serve(() => new Response("sent"))')).toBeVisible()
  await expect(page.getByRole('switch', { name: 'Verify JWT' })).toHaveAttribute('aria-checked', 'true')
})

test('open a preview branch, read its diff and guard deleting it', async ({ page }) => {
  await mockApi(page)
  await page.addInitScript(() => localStorage.setItem('supadeck.token', 'sbp_smoke'))
  await page.goto(`./projects/${project.ref}/branches`)
  await page.getByRole('button', { name: /feature-x/ }).click()
  await expect(page.getByRole('heading', { name: 'feature-x' })).toBeVisible()
  await page.getByRole('button', { name: 'Show diff' }).click()
  await expect(page.getByText('alter table public.orders add column note text;')).toBeVisible()
  await page.getByRole('button', { name: 'Delete branch' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('button', { name: 'Delete' })).toBeDisabled()
  await dialog.getByLabel(/to confirm/).fill('feature-x')
  await expect(dialog.getByRole('button', { name: 'Delete' })).toBeEnabled()
})

test('see API usage, disk and the billing link', async ({ page }) => {
  await mockApi(page)
  await page.addInitScript(() => localStorage.setItem('supadeck.token', 'sbp_smoke'))
  await page.goto(`./projects/${project.ref}/usage`)
  await expect(page.getByText('1,040')).toBeVisible()
  await expect(page.getByText('12.9K')).toBeVisible()
  await expect(page.getByRole('meter', { name: 'Disk used' })).toHaveAttribute('aria-valuenow', '25')
  await expect(page.getByRole('link', { name: 'Open billing' })).toHaveAttribute(
    'href',
    'https://supabase.com/dashboard/org/acme/billing',
  )
})
