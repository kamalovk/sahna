import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { App } from '../src/App'
import { setThemePreference } from '../src/theme/theme'

function Path() {
  return <span data-testid="path">{useLocation().pathname}</span>
}
const path = () => screen.getByTestId('path').textContent
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const link = (name: string | RegExp) => screen.getByRole('link', { name })

beforeEach(() => localStorage.clear())
afterEach(() => setThemePreference('system'))

describe('сквозной сценарий', () => {
  it('вход, покупка, билет, возврат, профиль, тема, создание, афиша и поиск', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/login']}>
        <App />
        <Path />
      </MemoryRouter>,
    )

    await user.type(screen.getByRole('textbox', { name: 'Номер телефона' }), '7001234567')
    await user.click(button('Получить код'))
    await user.paste('123456')
    await user.click(button('Войти'))
    expect(path()).toBe('/')

    await user.click(await screen.findByRole('link', { name: /Тихий Океан/ }))
    await user.click(await screen.findByRole('link', { name: 'Купить билет' }))
    await user.click(await screen.findByRole('button', { name: /^Оплатить/ }))
    await waitFor(() => expect(path()).toBe('/tickets'), { timeout: 2000 })

    await user.click(await screen.findByRole('link', { name: /^Открыть/ }))
    await user.click(await screen.findByRole('link', { name: 'Вернуть билет' }))
    await user.click(await screen.findByRole('button', { name: 'Вернуть билет' }))
    await waitFor(() => expect(path()).toBe('/tickets'))
    expect(await screen.findByText(/лист[е]? ожидания/i)).toBeInTheDocument()

    await user.click(link('Профиль'))
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('+7 700 123 45 67')
    await user.click(button('Тёмная'))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('sahna.theme')).toBe('dark')

    await user.click(link(/Создать событие/))
    await user.type(screen.getByLabelText('Название'), 'Сквозной вечер')
    await user.type(screen.getByLabelText('Дата'), '2026-12-12')
    await user.type(screen.getByLabelText('Начало'), '21:00')
    await user.type(screen.getByLabelText('Место'), 'Крыша')
    await user.click(button('Далее: билеты'))
    await user.click(button('Опубликовать'))
    await screen.findByRole('heading', { level: 1, name: 'Сквозной вечер' })

    await user.click(button('Назад'))
    expect(path()).toBe('/')
    expect(await screen.findByRole('link', { name: /Сквозной вечер/ })).toBeInTheDocument()

    await user.click(link('Поиск'))
    await user.type(screen.getByRole('searchbox'), 'сквоз')
    await user.click(await screen.findByRole('link', { name: /Сквозной вечер/ }))
    await user.click(await screen.findByRole('button', { name: 'Назад' }))
    expect(screen.getByRole('searchbox')).toHaveValue('сквоз')

    await user.click(link('Профиль'))
    expect(button('Тёмная')).toHaveAttribute('aria-pressed', 'true')
    await user.click(button('Светлая'))
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})
