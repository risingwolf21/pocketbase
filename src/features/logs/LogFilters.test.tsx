import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LogFilters, parseLogsSearch, type LogsSearch } from './LogFilters'

afterEach(() => vi.useRealTimers())

function setup(search: LogsSearch = {}) {
  const onChange = vi.fn()
  render(<LogFilters search={search} onChange={onChange} />)
  return { onChange }
}

describe('LogFilters', () => {
  it('starts on the API gateway over the last 15 minutes', () => {
    setup()
    expect(screen.getByLabelText('Source')).toHaveValue('edge_logs')
    expect(screen.getByRole('radio', { name: '15 min' })).toBeChecked()
  })

  it('clears the level filter when the source changes', async () => {
    const { onChange } = setup({ level: 'error' })
    await userEvent.selectOptions(screen.getByLabelText('Source'), 'postgres_logs')
    expect(onChange).toHaveBeenCalledWith({ source: 'postgres_logs', level: undefined })
  })

  it('offers a level filter only for sources that have levels', async () => {
    const { onChange } = setup({ source: 'edge_logs' })
    await userEvent.selectOptions(screen.getByLabelText('Show'), '5xx errors')
    expect(onChange).toHaveBeenCalledWith({ level: 'error' })

    render(<LogFilters search={{ source: 'postgrest_logs' }} onChange={vi.fn()} />)
    expect(screen.getAllByLabelText('Show')).toHaveLength(1)
  })

  it('searches for the trimmed text, and clears the search when emptied', async () => {
    const { onChange } = setup({ q: 'old' })
    const box = screen.getByRole('searchbox', { name: 'Search messages' })
    await userEvent.clear(box)
    await userEvent.type(box, '  timeout {Enter}')
    expect(onChange).toHaveBeenLastCalledWith({ q: 'timeout' })

    await userEvent.clear(box)
    await userEvent.click(screen.getByRole('button', { name: 'Search' }))
    expect(onChange).toHaveBeenLastCalledWith({ q: undefined })
  })

  it('switches to a preset range, dropping custom bounds', async () => {
    const { onChange } = setup({ range: 'custom', from: 1, to: 2 })
    await userEvent.click(screen.getByRole('radio', { name: '24 hours' }))
    expect(onChange).toHaveBeenCalledWith({ range: '24h', from: undefined, to: undefined })
  })

  it('applies a custom range of up to 24 hours and refuses a longer one', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-20T12:00'), toFake: ['Date'] })
    const { onChange } = setup({ range: 'custom' })
    const from = screen.getByLabelText('From')
    const to = screen.getByLabelText('To')
    fireEvent.change(from, { target: { value: '2026-12-18T08:00' } })
    fireEvent.change(to, { target: { value: '2026-12-19T09:00' } })
    expect(screen.getByText(/24 hours at a time/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled()

    fireEvent.change(to, { target: { value: '2026-12-18T09:30' } })
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }))
    expect(onChange).toHaveBeenCalledWith({
      from: new Date('2026-12-18T08:00').getTime(),
      to: new Date('2026-12-18T09:30').getTime(),
    })
  })
})

describe('parseLogsSearch', () => {
  it('keeps known values and drops anything else from the URL', () => {
    expect(
      parseLogsSearch({ source: 'auth_logs', range: '1h', q: 'x', level: 'warning', from: 5, to: 'soon' }),
    ).toEqual({ source: 'auth_logs', range: '1h', q: 'x', level: 'warning', from: 5, to: undefined })
    expect(parseLogsSearch({ source: 'nope', range: '7d', q: '', level: 'debug' })).toEqual({
      source: undefined,
      range: undefined,
      q: undefined,
      level: undefined,
      from: undefined,
      to: undefined,
    })
  })
})
