import { http, HttpResponse } from 'msw'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { API, server } from '@/test/msw'
import { withQueryClient } from '@/test/utils'
import { saveToken } from '@/lib/settings'
import { Secrets } from './Secrets'

beforeEach(() => saveToken('sbp_test'))

function serve() {
  const calls: { method: string; body: unknown }[] = []
  server.use(
    http.get(`${API}/v1/projects/r1/secrets`, () =>
      HttpResponse.json([{ name: 'STRIPE_KEY', value: 'a1b2c3digest', updated_at: '2026-12-01T00:00:00Z' }]),
    ),
    http.post(`${API}/v1/projects/r1/secrets`, async ({ request }) => {
      calls.push({ method: 'POST', body: await request.json() })
      return new HttpResponse(null, { status: 201 })
    }),
    http.delete(`${API}/v1/projects/r1/secrets`, async ({ request }) => {
      calls.push({ method: 'DELETE', body: await request.json() })
      return new HttpResponse(null, { status: 200 })
    }),
  )
  const { wrapper } = withQueryClient()
  render(<Secrets projectRef="r1" />, { wrapper })
  return calls
}

describe('Secrets', () => {
  it('lists names and never shows the values the API sends', async () => {
    serve()
    expect(await screen.findByText('STRIPE_KEY')).toBeInTheDocument()
    expect(screen.queryByText(/a1b2c3digest/)).not.toBeInTheDocument()
  })

  it('adds a secret', async () => {
    const calls = serve()
    await screen.findByText('STRIPE_KEY')
    await userEvent.click(screen.getByRole('button', { name: 'Add secret' }))
    const sheet = await screen.findByRole('dialog')
    await userEvent.type(within(sheet).getByLabelText('Name'), 'OPENAI_KEY')
    await userEvent.type(within(sheet).getByLabelText('Value'), 'sk-123')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save secret' }))
    await waitFor(() => expect(calls).toEqual([{ method: 'POST', body: [{ name: 'OPENAI_KEY', value: 'sk-123' }] }]))
  })

  it('refuses reserved names', async () => {
    const calls = serve()
    await screen.findByText('STRIPE_KEY')
    await userEvent.click(screen.getByRole('button', { name: 'Add secret' }))
    const sheet = await screen.findByRole('dialog')
    await userEvent.type(within(sheet).getByLabelText('Name'), 'SUPABASE_URL')
    await userEvent.type(within(sheet).getByLabelText('Value'), 'x')
    await userEvent.click(within(sheet).getByRole('button', { name: 'Save secret' }))
    expect(await within(sheet).findByText(/reserved/)).toBeInTheDocument()
    expect(calls).toEqual([])
  })

  it('deletes a secret only after confirming', async () => {
    const calls = serve()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete STRIPE_KEY' }))
    const dialog = await screen.findByRole('dialog')
    expect(calls).toEqual([])
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(calls).toEqual([{ method: 'DELETE', body: ['STRIPE_KEY'] }]))
    await waitFor(() => expect(screen.queryByText('STRIPE_KEY')).not.toBeInTheDocument())
  })
})
