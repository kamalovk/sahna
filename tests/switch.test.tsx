import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Switch } from '../src/components/Switch'

function Host({ initial, description }: { initial: boolean; description?: string }) {
  const [checked, setChecked] = useState(initial)
  return <Switch title="Возврат по номиналу" description={description} checked={checked} onChange={setChecked} />
}

describe('Switch', () => {
  it('role=switch с именем и описанием', () => {
    render(<Host initial description="Через лист ожидания" />)
    const control = screen.getByRole('switch', { name: 'Возврат по номиналу' })
    expect(control).toBeChecked()
    expect(control).toHaveAccessibleDescription('Через лист ожидания')
    expect(control).toHaveAttribute('type', 'button')
  })

  it('переключается кликом, Space и Enter, фокус сохраняется', async () => {
    const user = userEvent.setup()
    render(<Host initial={false} />)
    const control = screen.getByRole('switch')
    expect(control).not.toBeChecked()
    await user.click(control)
    expect(control).toBeChecked()
    await user.keyboard(' ')
    expect(control).not.toBeChecked()
    await user.keyboard('{Enter}')
    expect(control).toBeChecked()
    expect(control).toHaveFocus()
  })
})
