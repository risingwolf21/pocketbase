import { http, HttpResponse } from 'msw'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { API, server } from '@/test/msw'
import { withQueryClient } from '@/test/utils'
import { saveToken } from '@/lib/settings'
import { ObjectBrowser } from './ObjectBrowser'

const STORAGE = 'https://r1.supabase.co/storage/v1'

beforeEach(() => {
  saveToken('sbp_test')
  server.use(
    http.get(`${API}/v1/projects/r1/api-keys`, () => HttpResponse.json([{ name: 'default', type: 'secret', api_key: 'sb_secret_k' }])),
    http.post(`${STORAGE}/object/list/docs`, () =>
      HttpResponse.json([
        { name: 'drafts', id: null, metadata: null },
        { name: 'report.pdf', id: 'o1', updated_at: '2026-12-01T00:00:00Z', metadata: { size: 1536, mimetype: 'application/pdf' } },
      ]),
    ),
  )
})

function renderBrowser() {
  const onOpenFolder = vi.fn()
  const { wrapper } = withQueryClient()
  render(<ObjectBrowser projectRef="r1" bucket="docs" prefix="" onOpenFolder={onOpenFolder} />, { wrapper })
  return { onOpenFolder }
}

describe('ObjectBrowser', () => {
  it('shows folders and files and opens a folder', async () => {
    const { onOpenFolder } = renderBrowser()
    expect(await screen.findByText('report.pdf')).toBeInTheDocument()
    expect(screen.getByText(/^1.5 KB/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /drafts/ }))
    expect(onOpenFolder).toHaveBeenCalledWith('drafts/')
  })

  it('uploads a chosen file into the folder', async () => {
    let uploaded: string | undefined
    server.use(
      http.post(`${STORAGE}/object/docs/notes.txt`, async ({ request }) => {
        uploaded = await request.text()
        return HttpResponse.json({ Key: 'docs/notes.txt' })
      }),
    )
    renderBrowser()
    await screen.findByText('report.pdf')
    await userEvent.upload(screen.getByLabelText('Upload files'), new File(['hi'], 'notes.txt', { type: 'text/plain' }))
    await waitFor(() => expect(uploaded).toBe('hi'))
  })

  it('deletes a file only after confirming', async () => {
    let body: unknown
    server.use(
      http.delete(`${STORAGE}/object/docs`, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json([])
      }),
    )
    renderBrowser()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete report.pdf' }))
    const dialog = await screen.findByRole('dialog')
    expect(body).toBeUndefined()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(body).toEqual({ prefixes: ['report.pdf'] }))
    await waitFor(() => expect(screen.queryByText('report.pdf')).not.toBeInTheDocument())
  })
})
