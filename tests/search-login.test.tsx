import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BrowserRouter, MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../src/App'
import { matchesWhen } from '../src/lib/filterEvents'
import { phoneDigits } from '../src/lib/phone'

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
const button = (name: string) => screen.getByRole('button', { name })
const link = (name: string | RegExp) => screen.getByRole('link', { name })
const h1 = () => screen.getByRole('heading', { level: 1 }).textContent

beforeEach(() => localStorage.clear())
afterEach(() => vi.useRealTimers())

describe('поиск', () => {
  it('запрос запоминается, удаляется из истории; пустое состояние сбрасывается', async () => {
    const user = userEvent.setup()
    open('/search')
    const field = screen.getByRole('searchbox', { name: 'Поиск' })
    expect(field).toHaveFocus()
    expect(screen.queryByText('Недавнее')).not.toBeInTheDocument()

    await user.type(field, 'джаз{Enter}')
    expect(await screen.findByRole('link', { name: /Джаз в подвале/ })).toBeInTheDocument()
    await user.clear(field)
    await user.click(button('джаз'))
    expect(field).toHaveValue('джаз')
    await user.clear(field)
    await user.click(button('Удалить из истории: джаз'))
    expect(screen.queryByText('Недавнее')).not.toBeInTheDocument()

    await user.type(field, 'zzz')
    expect(await screen.findByText('Ничего не нашлось')).toBeInTheDocument()
    await user.click(button('Сбросить фильтры'))
    expect(field).toHaveValue('')
  })

  it('плитка категории показывает результаты', async () => {
    const user = userEvent.setup()
    open('/search')
    await user.click(button('Стендап'))
    expect(await screen.findByRole('link', { name: /Открытый микрофон/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Тихий Океан/ })).not.toBeInTheDocument()
  })

  it('повторное нажатие вкладки сбрасывает запрос и не добавляет запись в историю', async () => {
    const user = userEvent.setup()
    window.history.replaceState(null, '', '/')
    render(
      <BrowserRouter>
        <App />
      </BrowserRouter>,
    )
    await user.click(link('Поиск'))
    await user.type(screen.getByRole('searchbox'), 'джаз')
    const length = window.history.length
    await user.click(link('Поиск'))
    expect(screen.getByRole('searchbox')).toHaveValue('')
    expect(screen.getByRole('searchbox')).toHaveFocus()
    expect(window.location.search).toBe('')
    expect(window.history.length).toBe(length)
    await user.type(screen.getByRole('searchbox'), 'абв')
    expect(screen.getByRole('searchbox')).toHaveValue('абв')
  })

  it('быстрые даты считаются по Алматы', () => {
    // Сейчас понедельник, 7 декабря.
    const at = (startsAt: string) => ({ startsAt })
    expect(matchesWhen(at('2026-12-07T23:30:00+05:00'), 'today')).toBe(true)
    expect(matchesWhen(at('2026-12-08T00:30:00+05:00'), 'tomorrow')).toBe(true)
    expect(matchesWhen(at('2026-12-13T20:00:00+05:00'), 'weekend')).toBe(true)
    expect(matchesWhen(at('2026-12-19T21:00:00+05:00'), 'weekend')).toBe(false)
  })
})

describe('вход и профиль', () => {
  it('после входа «назад» ведёт не на вход, а туда, откуда пришли', async () => {
    const user = userEvent.setup()
    window.history.replaceState(null, '', '/profile')
    render(
      <BrowserRouter>
        <App />
      </BrowserRouter>,
    )
    await user.click(link('Войти'))
    await user.type(screen.getByRole('textbox'), '7001234567{Enter}')
    await user.paste('123456')
    await user.click(button('Войти'))
    expect(window.location.pathname).toBe('/')
    act(() => window.history.back())
    await waitFor(() => expect(window.location.pathname).toBe('/profile'))
  })

  it('номер из вставки приводится к 10 цифрам', () => {
    for (const input of ['+7 700 123 45 67', '8 (700) 123-45-67', '77001234567', '7001234567']) {
      expect(phoneDigits(input)).toBe('7001234567')
    }
  })

  it('полный путь: проверка номера, вставка кода, вход, выход', async () => {
    const user = userEvent.setup()
    open('/profile')
    await user.click(link('Войти'))
    const phone = screen.getByRole('textbox', { name: 'Номер телефона' })
    await user.type(phone, '700')
    await user.click(button('Получить код'))
    expect(phone).toBeInvalid()
    await user.type(phone, '1234567')
    await user.click(button('Получить код'))

    expect(screen.getByText('+7 700 123 45 67')).toBeInTheDocument()
    const first = screen.getByRole('textbox', { name: 'Цифра 1' })
    expect(first).toHaveFocus()
    expect(first).toHaveAttribute('autocomplete', 'one-time-code')
    expect(button('Войти')).toBeDisabled()

    await user.click(link('Изменить номер'))
    expect(screen.getByRole('textbox', { name: 'Номер телефона' })).toHaveValue('700 123 45 67')
    await user.click(button('Получить код'))

    await user.paste('123 456')
    expect(screen.getByRole('textbox', { name: 'Цифра 6' })).toHaveValue('6')
    await user.click(button('Войти'))
    await user.click(link('Профиль'))
    expect(h1()).toBe('+7 700 123 45 67')

    await user.click(button('Выйти'))
    await user.click(button('Закрыть'))
    expect(h1()).toBe('Вы не вошли')
  })

  it('ввод по цифре, Backspace и автоподстановка', async () => {
    const user = userEvent.setup()
    open('/login')
    await user.type(screen.getByRole('textbox'), '7001234567{Enter}')
    const cell = (n: number) => screen.getByRole('textbox', { name: `Цифра ${n}` })
    await user.keyboard('12')
    expect(cell(3)).toHaveFocus()
    await user.keyboard('{Backspace}')
    expect(cell(2)).toHaveFocus()
    expect(cell(2)).toHaveValue('')
    fireEvent.change(cell(1), { target: { value: '654321' } })
    expect(cell(6)).toHaveValue('1')
    expect(button('Войти')).toBeEnabled()
  })

  it('таймер повторной отправки доходит до кнопки', async () => {
    localStorage.setItem('sahna.login', JSON.stringify({ phone: '7001234567', sentAt: Date.now() }))
    vi.useFakeTimers({ now: Date.now() })
    open('/login/code')
    expect(screen.getByText('Отправить код повторно через 1:00')).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(61_000))
    fireEvent.click(button('Отправить код повторно'))
    expect(screen.getByText('Отправить код повторно через 1:00')).toBeInTheDocument()
  })

  it('тема переключается из профиля, Қаз неактивен', async () => {
    const user = userEvent.setup()
    open('/profile')
    expect(button('Қаз')).toBeDisabled()
    expect(button('Способы оплаты')).toBeDisabled()
    await user.click(button('Тёмная'))
    expect(document.documentElement.dataset.theme).toBe('dark')
    await user.click(button('Авто'))
    expect(link(/Создать событие/)).toHaveAttribute('href', '/create')
  })
})
