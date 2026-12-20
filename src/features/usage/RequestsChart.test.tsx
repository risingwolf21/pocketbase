import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { ApiCountPoint } from '@/lib/usage'
import { RequestsChart } from './RequestsChart'

const point = (hour: number, rest: number, auth: number): ApiCountPoint => ({
  time: Date.UTC(2026, 11, 20, hour),
  rest,
  auth,
  storage: 0,
  realtime: 0,
  total: rest + auth,
})

describe('RequestsChart', () => {
  const series = [point(8, 10, 2), point(9, 1200, 34), point(10, 5, 0)]

  it('reads each point with the arrow keys, listing every service', async () => {
    render(<RequestsChart series={series} interval="1day" />)
    await userEvent.tab()
    await userEvent.keyboard('{ArrowRight}{ArrowRight}')
    const readout = screen.getByRole('status')
    expect(readout).toHaveTextContent('1,234')
    expect(readout).toHaveTextContent(/REST\s*1,200/)
    expect(readout).toHaveTextContent(/Auth\s*34/)
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('has the same numbers in a table', () => {
    render(<RequestsChart series={series} interval="1day" />)
    const rows = screen.getAllByRole('row', { hidden: true })
    expect(rows).toHaveLength(4)
    expect(rows[1]).toHaveTextContent('5')
  })
})
