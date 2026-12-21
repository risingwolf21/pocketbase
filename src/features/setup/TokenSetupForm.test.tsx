import { http, HttpResponse } from 'msw'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { API, server } from '@/test/msw'
import { getSettings } from '@/lib/settings'
import { TokenSetupForm } from './TokenSetupForm'

describe('TokenSetupForm', () => {
  it('links to the Supabase token page', () => {
    render(<TokenSetupForm onSaved={() => {}} />)
    expect(screen.getByRole('link', { name: /create a token/i })).toHaveAttribute(
      'href',
      'https://supabase.com/dashboard/account/tokens',
    )
  })

  it('checks the token against the API, saves it and reports who it belongs to', async () => {
    let auth: string | null = null
    server.use(
      http.get(`${API}/v1/profile`, ({ request }) => {
        auth = request.headers.get('authorization')
        return HttpResponse.json({ gotrue_id: 'u1', primary_email: 'me@example.com', username: 'me' })
      }),
    )
    const onSaved = vi.fn()
    render(<TokenSetupForm onSaved={onSaved} />)

    await userEvent.type(screen.getByLabelText(/access token/i), 'sbp_good')
    await userEvent.click(screen.getByRole('button', { name: /connect/i }))

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ email: 'me@example.com', username: 'me' }))
    expect(auth).toBe('Bearer sbp_good')
    expect(getSettings().token).toBe('sbp_good')
  })

  it.each([
    ['sb_secret_abc123', /project secret key/i],
    ['sb_publishable_abc123', /project publishable key/i],
    ['eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig', /project API key/i],
  ])('refuses %s without sending it anywhere and says which token to use', async (value, kind) => {
    const sent = vi.fn()
    server.use(http.get(`${API}/v1/profile`, () => (sent(), HttpResponse.json({}))))
    render(<TokenSetupForm onSaved={() => {}} />)

    await userEvent.type(screen.getByLabelText(/access token/i), value)
    await userEvent.click(screen.getByRole('button', { name: /connect/i }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(kind)
    expect(alert).toHaveTextContent(/personal access token/i)
    expect(sent).not.toHaveBeenCalled()
    expect(getSettings().token).toBeNull()
  })

  it('points at the forwarder setting when the API cannot be reached', async () => {
    server.use(http.get(`${API}/v1/profile`, () => HttpResponse.error()))
    render(<TokenSetupForm onSaved={() => {}} />)

    await userEvent.type(screen.getByLabelText(/access token/i), 'sbp_good')
    await userEvent.click(screen.getByRole('button', { name: /connect/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/use a different api base url/i)
  })

  it('explains a rejected token and does not save it', async () => {
    server.use(http.get(`${API}/v1/profile`, () => new HttpResponse(null, { status: 401 })))
    const onSaved = vi.fn()
    render(<TokenSetupForm onSaved={onSaved} />)

    await userEvent.type(screen.getByLabelText(/access token/i), 'sbp_bad')
    await userEvent.click(screen.getByRole('button', { name: /connect/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/rejected/i)
    expect(onSaved).not.toHaveBeenCalled()
    expect(getSettings().token).toBeNull()
  })

  it('can check the token through a custom API base URL', async () => {
    server.use(
      http.get('https://sb.example.workers.dev/v1/profile', () =>
        HttpResponse.json({ gotrue_id: 'u1', primary_email: null, username: 'me' }),
      ),
    )
    const onSaved = vi.fn()
    render(<TokenSetupForm onSaved={onSaved} />)

    await userEvent.click(screen.getByText(/use a different api base url/i))
    const base = screen.getByLabelText(/api base url/i)
    await userEvent.clear(base)
    await userEvent.type(base, 'https://sb.example.workers.dev')
    await userEvent.type(screen.getByLabelText(/access token/i), 'sbp_good')
    await userEvent.click(screen.getByRole('button', { name: /connect/i }))

    await waitFor(() => expect(onSaved).toHaveBeenCalled())
    expect(getSettings().apiBaseUrl).toBe('https://sb.example.workers.dev')
  })
})

describe('TokenSetupForm base URL check', () => {
  it('never sends the token to a plain-http base URL', async () => {
    let called = false
    server.use(
      http.get('http://proxy.example.com/v1/profile', () => {
        called = true
        return HttpResponse.json({ gotrue_id: 'u1', primary_email: null, username: 'me' })
      }),
    )
    const onSaved = vi.fn()
    render(<TokenSetupForm onSaved={onSaved} />)

    await userEvent.click(screen.getByText(/use a different api base url/i))
    const base = screen.getByLabelText(/api base url/i)
    await userEvent.clear(base)
    await userEvent.type(base, 'http://proxy.example.com')
    await userEvent.type(screen.getByLabelText(/access token/i), 'sbp_good')
    await userEvent.click(screen.getByRole('button', { name: /connect/i }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/https/)
    expect(called).toBe(false)
    expect(onSaved).not.toHaveBeenCalled()
    expect(getSettings().token).toBeNull()
  })
})
