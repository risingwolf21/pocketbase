import { http, HttpResponse } from 'msw'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { API, server } from '@/test/msw'
import { withQueryClient } from '@/test/utils'
import { saveToken } from '@/lib/settings'
import type { EdgeFunction } from '@/api/types'
import { FunctionDetail } from './FunctionDetail'

beforeEach(() => saveToken('sbp_test'))

const fn: EdgeFunction = {
  id: 'f1',
  slug: 'send-email',
  name: 'send-email',
  status: 'ACTIVE',
  version: 7,
  created_at: Date.now() - 86_400_000,
  updated_at: Date.now() - 3_600_000,
  verify_jwt: true,
  entrypoint_path: 'file:///tmp/send-email/index.ts',
}

function renderDetail(onDeleted = vi.fn()) {
  server.use(
    http.get(`${API}/v1/projects/r1/functions/send-email/body`, () =>
      new HttpResponse('Deno.serve(() => new Response("sent"))', { headers: { 'content-type': 'text/plain' } }),
    ),
  )
  const { wrapper } = withQueryClient()
  render(<FunctionDetail projectRef="r1" fn={fn} onDeleted={onDeleted} onRedeploy={vi.fn()} />, { wrapper })
  return { onDeleted }
}

describe('FunctionDetail', () => {
  it('shows the deployed source', async () => {
    renderDetail()
    expect(await screen.findByText('Deno.serve(() => new Response("sent"))')).toBeInTheDocument()
  })

  it('turns JWT verification off', async () => {
    let body: unknown
    server.use(
      http.patch(`${API}/v1/projects/r1/functions/send-email`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ ...fn, verify_jwt: false })
      }),
    )
    renderDetail()
    const toggle = screen.getByRole('switch', { name: /verify jwt/i })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(toggle)
    await waitFor(() => expect(body).toEqual({ verify_jwt: false }))
  })

  it('deletes only after the function name is typed', async () => {
    let deleted = false
    server.use(
      http.delete(`${API}/v1/projects/r1/functions/send-email`, () => {
        deleted = true
        return new HttpResponse(null, { status: 200 })
      }),
    )
    const { onDeleted } = renderDetail()
    await userEvent.click(screen.getByRole('button', { name: 'Delete function' }))
    const dialog = await screen.findByRole('dialog')
    const confirm = dialog.querySelector('button[type="submit"]') as HTMLButtonElement
    expect(confirm).toBeDisabled()
    await userEvent.type(screen.getByLabelText(/to confirm/), 'send-emai')
    expect(confirm).toBeDisabled()
    await userEvent.type(screen.getByLabelText(/to confirm/), 'l')
    await userEvent.click(confirm)
    await waitFor(() => expect(onDeleted).toHaveBeenCalled())
    expect(deleted).toBe(true)
  })
})
