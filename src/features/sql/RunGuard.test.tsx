import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RunGuard } from './RunGuard'

function setup(sql: string, onRun = vi.fn()) {
  render(
    <RunGuard projectName="billing-prod" onRun={onRun}>
      {(request) => <button onClick={() => request(sql)}>Run</button>}
    </RunGuard>,
  )
  return { onRun }
}

describe('RunGuard', () => {
  it('runs harmless SQL straight away', async () => {
    const { onRun } = setup('select * from users')
    await userEvent.click(screen.getByRole('button', { name: 'Run' }))
    expect(onRun).toHaveBeenCalledWith('select * from users')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('asks first for SQL that drops, deletes, truncates or alters, naming the project', async () => {
    const { onRun } = setup('delete from users')
    await userEvent.click(screen.getByRole('button', { name: 'Run' }))

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveTextContent('billing-prod')
    expect(dialog).toHaveTextContent('delete from users')
    expect(onRun).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: /run on billing-prod/i }))
    expect(onRun).toHaveBeenCalledWith('delete from users')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('does not run when the confirmation is cancelled', async () => {
    const { onRun } = setup('drop table users')
    await userEvent.click(screen.getByRole('button', { name: 'Run' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onRun).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
