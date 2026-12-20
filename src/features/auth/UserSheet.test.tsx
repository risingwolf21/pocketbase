import { http, HttpResponse } from 'msw'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { API, server } from '@/test/msw'
import { withQueryClient } from '@/test/utils'
import { saveToken } from '@/lib/settings'
import type { AuthUser } from '@/api/hooks/authUsers'
import { UserSheet } from './UserSheet'

const AUTH = 'https://r1.supabase.co/auth/v1'

const user: AuthUser = {
  id: 'u1',
  email: 'ada@example.com',
  created_at: '2026-01-01T00:00:00Z',
  last_sign_in_at: null,
  banned_until: null,
  app_metadata: { provider: 'email' },
  user_metadata: { name: 'Ada' },
}

beforeEach(() => {
  saveToken('sbp_test')
  server.use(
    http.get(`${API}/v1/projects/r1/api-keys`, () => HttpResponse.json([{ name: 'default', type: 'secret', api_key: 'sb_secret_k' }])),
  )
})

function renderSheet(u: AuthUser = user) {
  const onOpenChange = vi.fn()
  const { wrapper } = withQueryClient()
  render(<UserSheet projectRef="r1" user={u} onOpenChange={onOpenChange} />, { wrapper })
  return { onOpenChange }
}

describe('UserSheet', () => {
  it('bans a user', async () => {
    let body: unknown
    server.use(
      http.put(`${AUTH}/admin/users/u1`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ ...user, banned_until: '2126-01-01T00:00:00Z' })
      }),
    )
    renderSheet()
    await userEvent.click(screen.getByRole('button', { name: 'Ban user' }))
    await waitFor(() => expect(body).toEqual({ ban_duration: '876000h' }))
  })

  it('offers unban for a banned user', async () => {
    renderSheet({ ...user, banned_until: '2126-01-01T00:00:00Z' })
    expect(screen.getByRole('button', { name: 'Unban user' })).toBeInTheDocument()
    expect(screen.getByText('Banned until')).toBeInTheDocument()
  })

  it('deletes only after the email is typed', async () => {
    let deleted = false
    server.use(
      http.delete(`${AUTH}/admin/users/u1`, () => {
        deleted = true
        return HttpResponse.json({})
      }),
    )
    const { onOpenChange } = renderSheet()
    await userEvent.click(screen.getByRole('button', { name: 'Delete user' }))
    const dialog = await screen.findByRole('dialog', { name: /delete ada@example.com/i })
    const confirm = within(dialog).getByRole('button', { name: 'Delete' })
    expect(confirm).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText(/to confirm/), 'ada@example.com')
    await userEvent.click(confirm)
    await waitFor(() => expect(deleted).toBe(true))
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })
})
