import { http, HttpResponse } from 'msw'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { API, server } from '@/test/msw'
import { withQueryClient } from '@/test/utils'
import { saveToken } from '@/lib/settings'
import { Migrations } from './Migrations'

beforeEach(() => saveToken('sbp_test'))

describe('Migrations', () => {
  it('opens a migration and shows its statements as one script', async () => {
    server.use(
      http.get(`${API}/v1/projects/r1/database/migrations`, () =>
        HttpResponse.json([{ version: '20261201000000', name: 'create_orders' }]),
      ),
      http.get(`${API}/v1/projects/r1/database/migrations/20261201000000`, () =>
        HttpResponse.json({
          version: '20261201000000',
          name: 'create_orders',
          statements: ['create table orders (id bigint)', 'alter table orders enable row level security'],
        }),
      ),
    )
    const { wrapper } = withQueryClient()
    render(<Migrations projectRef="r1" />, { wrapper })
    await userEvent.click(await screen.findByRole('button', { name: /create_orders/ }))
    const sheet = await screen.findByRole('dialog')
    expect(await within(sheet).findByText(/create table orders \(id bigint\);\s+alter table orders enable row level security;/)).toBeInTheDocument()
  })
})
