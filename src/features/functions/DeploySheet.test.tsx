import { http, HttpResponse } from 'msw'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { API, server } from '@/test/msw'
import { withQueryClient } from '@/test/utils'
import { saveToken } from '@/lib/settings'
import { DeploySheet } from './DeploySheet'

beforeEach(() => saveToken('sbp_test'))

function serveDeploy() {
  const seen: { slug: string | null; metadata: unknown; file: string; fileName: string }[] = []
  server.use(
    http.post(`${API}/v1/projects/r1/functions/deploy`, async ({ request }) => {
      const form = await request.formData()
      const file = form.get('file') as File
      seen.push({
        slug: new URL(request.url).searchParams.get('slug'),
        metadata: JSON.parse(form.get('metadata') as string),
        file: await file.text(),
        fileName: file.name,
      })
      return HttpResponse.json({ id: 'f1', slug: 'hello', name: 'hello', status: 'ACTIVE', version: 1 }, { status: 201 })
    }),
  )
  return seen
}

function renderSheet(slug?: string, existing: { slug: string; verify_jwt?: boolean }[] = []) {
  const onDeployed = vi.fn()
  const { client, wrapper } = withQueryClient()
  if (existing.length) client.setQueryData(['projects', 'r1', 'functions'], existing)
  render(<DeploySheet projectRef="r1" open slug={slug} onOpenChange={vi.fn()} onDeployed={onDeployed} />, { wrapper })
  return { onDeployed }
}

describe('DeploySheet', () => {
  it('deploys pasted source under a new name', async () => {
    const seen = serveDeploy()
    const { onDeployed } = renderSheet()
    await userEvent.type(screen.getByLabelText('Name'), 'hello')
    await userEvent.click(screen.getByLabelText('Source'))
    await userEvent.paste('Deno.serve(() => new Response("hi"))')
    await userEvent.click(screen.getByRole('button', { name: 'Deploy' }))

    await waitFor(() => expect(onDeployed).toHaveBeenCalledWith('hello'))
    expect(seen).toEqual([
      {
        slug: 'hello',
        metadata: { entrypoint_path: 'index.ts', name: 'hello', verify_jwt: true },
        file: 'Deno.serve(() => new Response("hi"))',
        fileName: 'index.ts',
      },
    ])
  })

  it('deploys a chosen file under its own file name', async () => {
    const seen = serveDeploy()
    renderSheet('hello')
    expect(screen.getByLabelText('Name')).toHaveValue('hello')
    await userEvent.upload(screen.getByLabelText(/choose a file/i), new File(['export default 1'], 'main.js'))
    expect(screen.getByLabelText('Source')).toHaveValue('export default 1')
    await userEvent.click(screen.getByRole('switch', { name: /verify jwt/i }))
    await userEvent.click(screen.getByRole('button', { name: 'Deploy' }))

    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0]).toMatchObject({ fileName: 'main.js', metadata: { entrypoint_path: 'main.js', verify_jwt: false } })
  })

  it('explains an invalid name and does not deploy', async () => {
    renderSheet()
    await userEvent.type(screen.getByLabelText('Name'), '1bad')
    await userEvent.click(screen.getByLabelText('Source'))
    await userEvent.paste('x')
    await userEvent.click(screen.getByRole('button', { name: 'Deploy' }))
    expect(await screen.findByText('Start with a letter.')).toBeInTheDocument()
  })

  it('will not replace an existing function from the new-function form', async () => {
    const seen = serveDeploy()
    renderSheet(undefined, [{ slug: 'hello', verify_jwt: true }])
    await userEvent.type(screen.getByLabelText('Name'), 'hello')
    await userEvent.click(screen.getByLabelText('Source'))
    await userEvent.paste('x')
    await userEvent.click(screen.getByRole('button', { name: 'Deploy' }))
    expect(await screen.findByText(/hello already exists/)).toBeInTheDocument()
    expect(seen).toEqual([])
  })

  it('keeps the function JWT setting for a new version', async () => {
    const seen = serveDeploy()
    renderSheet('hello', [{ slug: 'hello', verify_jwt: false }])
    expect(screen.getByRole('switch', { name: /verify jwt/i })).toHaveAttribute('aria-checked', 'false')
    await userEvent.click(screen.getByLabelText('Source'))
    await userEvent.paste('x')
    await userEvent.click(screen.getByRole('button', { name: 'Deploy' }))
    await waitFor(() => expect(seen).toHaveLength(1))
    expect(seen[0]).toMatchObject({ metadata: { verify_jwt: false } })
  })
})
