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
