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

test('deep links to a coming-soon section load', async ({ page }) => {
  await mockApi(page)
  await page.addInitScript(() => localStorage.setItem('supadeck.token', 'sbp_smoke'))
  await page.goto(`./projects/${project.ref}/logs`)
  await expect(page.getByRole('heading', { name: 'Logs is coming soon' })).toBeVisible()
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

  // Playwright's synthetic keys after select-all scramble CodeMirror input, so replace the text with fill().
  await editor.fill('drop table orders')
  await page.getByRole('button', { name: 'Run', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('billing-prod')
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
