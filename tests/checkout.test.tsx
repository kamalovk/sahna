import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from '../src/App'
import { getPendingOrder } from '../src/api/orders'

const N = ' '
const KEY = 'sahna.orders'

let go: (to: string | number) => void
function Probe() {
  const navigate = useNavigate()
  go = (to) => (typeof to === 'number' ? navigate(to) : navigate(to))
  return <span data-testid="path">{useLocation().pathname}</span>
}

function open(...entries: string[]) {
  render(
    <StrictMode>
      <MemoryRouter initialEntries={entries.length ? entries : ['/events/1/checkout']}>
        <App />
        <Probe />
      </MemoryRouter>
    </StrictMode>,
  )
  return userEvent.setup()
}

const path = () => screen.getByTestId('path').textContent
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const less = () => button('Билеты: меньше')
const more = () => button('Билеты: больше')
const payButton = () => screen.findByRole('button', { name: /^Оплатить|^Оплата…/ })
const qty = () => document.querySelector('output')!.textContent
const radio = (name: string) => screen.getByRole('radio', { name }) as HTMLInputElement
const orders = () => JSON.parse(localStorage.getItem(KEY) ?? '[]')
const heading = (name: string) => screen.findByRole('heading', { name })
const paid = () => waitFor(() => expect(path()).toBe('/tickets'), { timeout: 2000 })
const wait = (ms = 500) => act(() => new Promise<void>((r) => setTimeout(r, ms)))
const seed = (quantity: number, eventId = '1') =>
  localStorage.setItem(KEY, JSON.stringify([{ id: 'old', quantity, event: { id: eventId } }]))

afterEach(async () => {
  if (getPendingOrder('1')) await wait()
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('количество и суммы', () => {
  it('по умолчанию 2, границы 1 и 4, суммы с неразрывными пробелами', async () => {
    const user = open()
    const pay = await payButton()
    const check = (n: number, sum: string) => {
      expect(qty()).toBe(String(n))
      expect(pay.textContent).toBe(`Оплатить ${sum}`)
      const dd = [...document.querySelectorAll('dd')].map((el) => el.textContent)
      expect(dd).toEqual([sum, 'включён в цену', sum])
      expect(screen.getByText(`Билет × ${n}`)).toBeInTheDocument()
    }
    check(2, `12${N}000${N}₸`)
    await user.click(less())
    check(1, `6${N}000${N}₸`)
    expect(less()).toHaveAttribute('aria-disabled', 'true')
    await user.click(less())
    check(1, `6${N}000${N}₸`)
    for (let i = 0; i < 6; i++) await user.click(more())
    check(4, `24${N}000${N}₸`)
    expect(more()).toHaveAttribute('aria-disabled', 'true')
  })

  it('один способ оплаты выбран, по умолчанию Kaspi', async () => {
    const user = open()
    await payButton()
    const all = ['Kaspi Pay', 'Банковская карта', 'Apple Pay']
    const checked = () => all.filter((name) => radio(name).checked)
    expect(checked()).toEqual(['Kaspi Pay'])
    for (const name of ['Банковская карта', 'Apple Pay', 'Kaspi Pay']) {
      await user.click(radio(name))
      expect(checked()).toEqual([name])
    }
  })
})

describe('оплата', () => {
  it('записывает заказ и ведёт на /tickets с TabBar', async () => {
    const user = open()
    await payButton()
    await user.click(more())
    await user.click(radio('Apple Pay'))
    await user.click(await payButton())
    await paid()
    expect(orders()).toEqual([
      {
        id: expect.any(String),
        createdAt: expect.any(String),
        quantity: 3,
        total: 18000,
        paymentMethod: 'apple',
        event: {
          id: '1',
          title: 'Тихий Океан',
          startsAt: '2026-12-19T21:00:00+05:00',
          venueName: 'Клуб «Полюс»',
          art: 'rings',
        },
      },
    ])
    expect(screen.getByRole('navigation', { name: 'Основная навигация' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Билеты' })).toHaveAttribute('aria-current', 'page')
  })

  it('двойное нажатие даёт один заказ, выбор и «назад» заблокированы', async () => {
    open()
    const pay = await payButton()
    act(() => {
      pay.click()
      pay.click()
    })
    fireEvent.click(pay)
    expect(pay.textContent).toBe('Оплата…')
    expect(pay).toHaveAttribute('aria-disabled', 'true')
    expect(more()).toBeDisabled()
    expect(radio('Apple Pay')).toBeDisabled()
    expect(button('Назад')).toBeDisabled()
    await paid()
    expect(orders()).toHaveLength(1)
  })

  it('уход и возврат во время оплаты: тот же выбор, один заказ', async () => {
    const user = open('/events/1', '/events/1/checkout')
    await payButton()
    await user.click(more())
    await user.click(radio('Банковская карта'))
    await user.click(await payButton())
    act(() => go('/'))
    act(() => go('/events/1/checkout'))
    const pay = await payButton()
    expect(pay.textContent).toBe('Оплата…')
    expect(qty()).toBe('3')
    expect(radio('Банковская карта').checked).toBe(true)
    fireEvent.click(pay)
    await paid()
    expect(orders()).toHaveLength(1)
  })

  it('ушли и не вернулись: заказ записан, с другого экрана не перебрасывает', async () => {
    const user = open()
    await user.click(await payButton())
    act(() => go('/'))
    await wait()
    expect(path()).toBe('/')
    expect(orders()).toHaveLength(1)
  })

  it('ошибка: сообщение, повтор возможен', async () => {
    const user = open()
    await payButton()
    // сбой мока оплаты уже после задержки
    const broken = vi.spyOn(Date.prototype, 'toISOString').mockImplementation(() => {
      throw new Error('сбой')
    })
    await user.click(await payButton())
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось провести оплату')
    expect(orders()).toEqual([])
    expect(path()).toBe('/events/1/checkout')
    expect(more()).toBeEnabled()
    expect(button('Назад')).toBeEnabled()
    broken.mockRestore()
    await user.click(await payButton())
    expect(screen.queryByRole('alert')).toBeNull()
    await paid()
    expect(orders()).toHaveLength(1)
  })

  it('событие началось, пока открыто оформление: заказ не создаётся', async () => {
    const user = open()
    const pay = await payButton()
    vi.setSystemTime(new Date('2027-01-01'))
    await user.click(pay)
    await heading('Событие уже прошло')
    await wait(50)
    expect(orders()).toEqual([])
  })
})

describe('лимит 4 на аккаунт', () => {
  it.each([
    [1, '2', 'можно ещё 3', 3],
    [2, '2', 'можно ещё 2', 2],
    [3, '1', 'можно ещё 1', 1],
  ])('куплено %i', async (bought, start, hint, max) => {
    seed(bought)
    const user = open()
    await payButton()
    expect(qty()).toBe(start)
    expect(screen.getByText(new RegExp(hint))).toBeInTheDocument()
    for (let i = 0; i < 5; i++) await user.click(more())
    expect(qty()).toBe(String(max))
  })

  it('куплено 4: формы нет', async () => {
    seed(4)
    open()
    await heading('Лимит билетов исчерпан')
    expect(screen.queryByRole('button', { name: /Оплатить/ })).toBeNull()
    expect(screen.getByRole('link', { name: 'Мои билеты' })).toHaveAttribute('href', '/tickets')
  })

  it('две покупки по 2 исчерпывают лимит; заказы другого события не считаются', async () => {
    seed(4, '2')
    const user = open()
    await user.click(await payButton())
    await paid()
    act(() => go('/events/1/checkout'))
    await user.click(await payButton())
    await paid()
    act(() => go('/events/1/checkout'))
    await heading('Лимит билетов исчерпан')
    expect(orders()).toHaveLength(3)
  })
})

describe('прошедшее событие', () => {
  it.each(['2026-12-19T21:00:00+05:00', '2027-01-01T00:00:00+05:00'])(
    'в %s: нет покупки и скрыто с афиши',
    async (now) => {
      vi.setSystemTime(new Date(now))
      open('/events/1')
      await heading('Тихий Океан')
      expect(screen.getByText('Событие уже прошло')).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Купить билет' })).toBeNull()
      act(() => go('/events/1/checkout'))
      await heading('Событие уже прошло')
      expect(screen.queryByRole('button', { name: /Оплатить/ })).toBeNull()
      act(() => go('/'))
      await screen.findByText(/Пока нет предстоящих|Что/)
      await waitFor(() => expect(screen.queryByText('Загрузка…')).toBeNull())
      expect(screen.queryByText('Тихий Океан')).toBeNull()
    },
  )
})

describe('назад', () => {
  it('возвращает на событие', async () => {
    const user = open('/events/1')
    await user.click(await screen.findByRole('link', { name: 'Купить билет' }))
    await payButton()
    await user.click(button('Назад'))
    expect(path()).toBe('/events/1')
  })

  it('по прямой ссылке ведёт на событие', async () => {
    const user = open()
    await payButton()
    await user.click(button('Назад'))
    expect(path()).toBe('/events/1')
  })

  it('после оплаты не возвращает на оформление', async () => {
    const user = open('/events/1')
    await user.click(await screen.findByRole('link', { name: 'Купить билет' }))
    await user.click(await payButton())
    await paid()
    act(() => go(-1))
    expect(path()).toBe('/events/1')
  })
})
