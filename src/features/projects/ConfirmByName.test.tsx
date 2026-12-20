import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ConfirmByName } from './ConfirmByName'

function setup(onConfirm = vi.fn()) {
  render(
    <ConfirmByName
      open
      onOpenChange={() => {}}
      name="billing-prod"
      title="Delete billing-prod?"
      description="This removes the project and its data for good."
      actionLabel="Delete project"
      onConfirm={onConfirm}
    />,
  )
  return { onConfirm, button: screen.getByRole('button', { name: 'Delete project' }) }
}

describe('ConfirmByName', () => {
  it('keeps the action disabled until the project name is typed exactly', async () => {
    const { button, onConfirm } = setup()
    expect(button).toBeDisabled()

    await userEvent.type(screen.getByLabelText(/type billing-prod to confirm/i), 'billing')
    expect(button).toBeDisabled()

    await userEvent.type(screen.getByLabelText(/type billing-prod to confirm/i), '-prod')
    expect(button).toBeEnabled()

    await userEvent.click(button)
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it('does not confirm on Enter while the name is wrong', async () => {
    const { onConfirm } = setup()
    await userEvent.type(screen.getByLabelText(/type billing-prod to confirm/i), 'nope{Enter}')
    expect(onConfirm).not.toHaveBeenCalled()
  })
})

describe('ConfirmByName reopening', () => {
  it('clears the typed name when closed with Cancel and opened again', async () => {
    const props = {
      onOpenChange: () => {},
      name: 'billing-prod',
      title: 'Pause billing-prod?',
      description: 'Stops it.',
      actionLabel: 'Pause project',
      onConfirm: () => {},
    }
    const { rerender } = render(<ConfirmByName open {...props} />)
    await userEvent.type(screen.getByLabelText(/type billing-prod to confirm/i), 'billing-prod')
    expect(screen.getByRole('button', { name: 'Pause project' })).toBeEnabled()

    rerender(<ConfirmByName open={false} {...props} />)
    rerender(<ConfirmByName open {...props} />)
    expect(screen.getByLabelText(/type billing-prod to confirm/i)).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Pause project' })).toBeDisabled()
  })
})
