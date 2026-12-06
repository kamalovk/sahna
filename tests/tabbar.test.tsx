import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { TabBar } from '../src/components/TabBar'

describe('нижняя навигация', () => {
  it('четыре пункта, активный меняется по клику', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <TabBar />
      </MemoryRouter>,
    )
    const events = screen.getByRole('link', { name: 'Афиша' })
    const tickets = screen.getByRole('link', { name: 'Билеты' })
    expect(screen.getByRole('link', { name: 'Поиск' })).toHaveAttribute('href', '/search')
    expect(screen.getByRole('link', { name: 'Профиль' })).toHaveAttribute('href', '/profile')
    expect(events).toHaveAttribute('aria-current', 'page')
    await user.click(tickets)
    expect(tickets).toHaveAttribute('aria-current', 'page')
    expect(events).not.toHaveAttribute('aria-current')
  })
})
