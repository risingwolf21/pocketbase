import { http, HttpResponse } from 'msw'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { API, server } from '@/test/msw'
import { withQueryClient } from '@/test/utils'
import { saveToken } from '@/lib/settings'
import type { Branch } from '@/api/types'
import { BranchDetail } from './BranchDetail'

beforeEach(() => saveToken('sbp_test'))

const branch: Branch = {
  id: 'b-feat',
  name: 'feature-x',
  project_ref: 'featref',
  parent_project_ref: 'r1',
  is_default: false,
  persistent: false,
  git_branch: 'feature/x',
  status: 'MIGRATIONS_PASSED',
  created_at: '2026-12-10T00:00:00Z',
  updated_at: '2026-12-11T00:00:00Z',
  with_data: false,
}

// The detail links to the branch's own project, so it needs a router; a stub link is enough here.
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, params }: { children: React.ReactNode; params: { ref: string } }) => (
    <a href={`/projects/${params.ref}`}>{children}</a>
  ),
}))

function renderDetail(b: Branch = branch) {
  const onDeleted = vi.fn()
  server.use(http.get(`${API}/v1/projects/r1/branches`, () => HttpResponse.json([b])))
  const { wrapper } = withQueryClient()
  render(<BranchDetail projectRef="r1" branch={b} onDeleted={onDeleted} />, { wrapper })
  return { onDeleted }
}

function action(name: string) {
  const calls: unknown[] = []
  server.use(
    http.post(`${API}/v1/branches/featref/${name}`, async ({ request }) => {
      calls.push(await request.json())
      return HttpResponse.json({ workflow_run_id: 'run-1', message: 'ok' }, { status: 201 })
    }),
  )
  return calls
}

describe('BranchDetail', () => {
  it('links to the branch project and shows its git branch', () => {
    renderDetail()
    expect(screen.getByRole('link', { name: /open branch project/i })).toHaveAttribute('href', '/projects/featref')
    expect(screen.getByText('feature/x')).toBeInTheDocument()
  })

  it('loads the diff on demand and shows it as SQL', async () => {
    server.use(
      http.get(`${API}/v1/branches/featref/diff`, () =>
        HttpResponse.text('alter table orders add column note text;', { headers: { 'content-type': 'text/plain' } }),
      ),
    )
    renderDetail()
    await userEvent.click(screen.getByRole('button', { name: 'Show diff' }))
    expect(await screen.findByText('alter table orders add column note text;')).toBeInTheDocument()
  })

  it('merges into production only after the branch name is typed', async () => {
    const calls = action('merge')
    renderDetail()
    await userEvent.click(screen.getByRole('button', { name: 'Merge' }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('feature-x')
    const confirm = within(dialog).getByRole('button', { name: 'Merge' })
    expect(confirm).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText(/to confirm/), 'feature-x')
    expect(calls).toHaveLength(0)
    await userEvent.click(confirm)
    await waitFor(() => expect(calls).toEqual([{}]))
  })

  it('pushes straight away', async () => {
    const calls = action('push')
    renderDetail()
    await userEvent.click(screen.getByRole('button', { name: 'Push' }))
    await waitFor(() => expect(calls).toEqual([{}]))
  })

  it('resets only after the branch name is typed', async () => {
    const calls = action('reset')
    renderDetail()
    await userEvent.click(screen.getByRole('button', { name: 'Reset' }))
    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: 'Reset branch' })
    expect(confirm).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText(/to confirm/), 'feature-x')
    await userEvent.click(confirm)
    await waitFor(() => expect(calls).toEqual([{}]))
  })

  it('deletes only after the branch name is typed', async () => {
    let deleted = false
    server.use(
      http.delete(`${API}/v1/branches/featref`, () => {
        deleted = true
        return HttpResponse.json({ message: 'ok' })
      }),
    )
    const { onDeleted } = renderDetail()
    await userEvent.click(screen.getByRole('button', { name: 'Delete branch' }))
    const dialog = await screen.findByRole('dialog')
    const confirm = within(dialog).getByRole('button', { name: 'Delete' })
    await userEvent.type(within(dialog).getByLabelText(/to confirm/), 'feature-')
    expect(confirm).toBeDisabled()
    await userEvent.type(within(dialog).getByLabelText(/to confirm/), 'x')
    await userEvent.click(confirm)
    await waitFor(() => expect(onDeleted).toHaveBeenCalled())
    expect(deleted).toBe(true)
  })

  it('offers no branch actions on the production branch', () => {
    renderDetail({ ...branch, project_ref: 'r1', is_default: true, name: 'main' })
    expect(screen.queryByRole('button', { name: 'Merge' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete branch' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /open branch project/i })).not.toBeInTheDocument()
  })

  it('treats a branch on the parent project itself as production', () => {
    renderDetail({ ...branch, project_ref: 'r1', is_default: false })
    expect(screen.queryByRole('button', { name: 'Reset' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete branch' })).not.toBeInTheDocument()
  })
})
