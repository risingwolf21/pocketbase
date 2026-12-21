import { http, HttpResponse } from 'msw'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { API, server } from '@/test/msw'
import { withQueryClient } from '@/test/utils'
import { saveToken } from '@/lib/settings'
import { CreateBranchSheet } from './CreateBranchSheet'

beforeEach(() => saveToken('sbp_test'))

function renderSheet() {
  const onCreated = vi.fn()
  const { wrapper } = withQueryClient()
  render(<CreateBranchSheet projectRef="r1" open onOpenChange={vi.fn()} onCreated={onCreated} />, { wrapper })
  return { onCreated }
}

describe('CreateBranchSheet', () => {
  it('creates a persistent branch tied to a git branch', async () => {
    let body: unknown
    server.use(
      http.post(`${API}/v1/projects/r1/branches`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json({ name: 'staging', project_ref: 'stagingref' }, { status: 201 })
      }),
      http.get(`${API}/v1/projects/r1/branches`, () => HttpResponse.json([])),
    )
    const { onCreated } = renderSheet()
    await userEvent.type(screen.getByLabelText('Name'), 'staging')
    await userEvent.type(screen.getByLabelText(/git branch/i), 'develop')
    await userEvent.click(screen.getByRole('switch', { name: /persistent/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Create branch' }))
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('stagingref'))
    expect(body).toEqual({ branch_name: 'staging', git_branch: 'develop', persistent: true })
  })

  it('refuses a name with spaces without calling the API', async () => {
    renderSheet()
    await userEvent.type(screen.getByLabelText('Name'), 'my branch')
    await userEvent.click(screen.getByRole('button', { name: 'Create branch' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/without spaces/)
  })

  it('shows a plan refusal from the API', async () => {
    server.use(
      http.post(`${API}/v1/projects/r1/branches`, () =>
        HttpResponse.json({ message: 'Branching is not available on the Free plan.' }, { status: 402 }),
      ),
    )
    renderSheet()
    await userEvent.type(screen.getByLabelText('Name'), 'staging')
    await userEvent.click(screen.getByRole('button', { name: 'Create branch' }))
    expect(await screen.findByText('Branching is not available on the Free plan.')).toBeInTheDocument()
  })
})
