import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Stepper } from '../src/components/Stepper'
import { formatMoney } from '../src/lib/format'

function setup(props: { initial: number; min: number; max?: number; step?: number; format?: (v: number) => string }) {
  const onChange = vi.fn()
  const { initial, ...rest } = props
  function Host() {
    const [value, setValue] = useState(initial)
    return (
      <Stepper
        label="Билеты"
        value={value}
        onChange={(v) => {
          onChange(v)
          setValue(v)
        }}
        {...rest}
      />
    )
  }
  render(<Host />)
  return {
    user: userEvent.setup(),
    onChange,
    minus: screen.getByRole('button', { name: 'Билеты: меньше' }),
    plus: screen.getByRole('button', { name: 'Билеты: больше' }),
    value: () => screen.getByRole('status').textContent,
  }
}

describe('Stepper', () => {
  it('билеты 1–4, по умолчанию 2: не выходит за границы', async () => {
    const s = setup({ initial: 2, min: 1, max: 4 })
    for (let i = 0; i < 5; i++) await s.user.click(s.plus)
    expect(s.value()).toBe('4')
    expect(s.plus).toHaveAttribute('aria-disabled', 'true')
    expect(s.minus).toHaveAttribute('aria-disabled', 'false')
    for (let i = 0; i < 5; i++) await s.user.click(s.minus)
    expect(s.value()).toBe('1')
    expect(s.minus).toHaveAttribute('aria-disabled', 'true')
    expect(s.onChange.mock.calls.flat()).toEqual([3, 4, 3, 2, 1])
  })

  it.each([
    ['цена', 500, formatMoney(500), formatMoney(1000)],
    ['количество', 50, '50', '100'],
  ])('%s: шаг и минимум %i, без максимума', async (_n, step, atMin, next) => {
    const format = step === 500 ? formatMoney : String
    const s = setup({ initial: step, min: step, step, format })
    await s.user.click(s.minus)
    expect(s.onChange).not.toHaveBeenCalled()
    expect(s.value()).toBe(atMin)
    await s.user.click(s.plus)
    expect(s.value()).toBe(next)
    expect(s.plus).toHaveAttribute('aria-disabled', 'false')
  })

  it('неполный шаг прижимается к границе', async () => {
    const s = setup({ initial: 700, min: 500, max: 900, step: 500 })
    await s.user.click(s.minus)
    expect(s.value()).toBe('500')
    await s.user.click(s.plus)
    expect(s.value()).toBe('900')
  })

  it('фокус остаётся на кнопке при достижении границы (клавиатура)', async () => {
    const s = setup({ initial: 3, min: 1, max: 4 })
    s.plus.focus()
    await s.user.keyboard('{Enter}')
    expect(s.value()).toBe('4')
    expect(s.plus).toHaveFocus()
    await s.user.keyboard(' ')
    expect(s.value()).toBe('4')
    expect(s.plus).toHaveFocus()
    expect(s.plus).not.toBeDisabled()

    s.minus.focus()
    await s.user.keyboard('{Enter}{Enter}{Enter}{Enter}')
    expect(s.value()).toBe('1')
    expect(s.minus).toHaveFocus()
  })
})
