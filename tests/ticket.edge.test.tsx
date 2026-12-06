// Граничные случаи экранов билета и возврата.
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { verifyTotp } from '../server/src/totp'
import { getTickets, returnTicket } from '../src/api/tickets'
import { App } from '../src/App'
import { QrCode } from '../src/components/QrCode'
import { totp } from '../src/lib/totp'

const START = '2026-12-19T21:00:00+05:00'
const event = { id: '1', title: 'Тихий Океан', startsAt: START, venueName: 'Клуб «Полюс»', art: 'rings' }
const order = (patch: object = {}) => ({ id: 'a', quantity: 2, total: 12000, event, ...patch })
const store = (...orders: unknown[]) => localStorage.setItem('sahna.orders', JSON.stringify(orders))

function Probe() {
  return <span data-testid="path">{useLocation().pathname}</span>
}
function open(entry: string) {
  render(
    <StrictMode>
      <MemoryRouter initialEntries={[entry]}>
        <App />
        <Probe />
      </MemoryRouter>
    </StrictMode>,
  )
  return userEvent.setup()
}
const path = () => screen.getByTestId('path').textContent
const qr = () => screen.getByRole('img', { name: 'QR-код билета' }).innerHTML
const button = (name: string) => screen.getByRole('button', { name })

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('TOTP', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'

  it('векторы RFC 4226 при шаге 15 секунд', () => {
    expect([0, 14_999, 15_000, 30_000].map((time) => totp(secret, time))).toEqual([
      '755224', '755224', '287082', '359152',
    ])
  })

  it('сканер принимает соседний интервал, но не старый скриншот', () => {
    const code = totp(secret, 150_000)
    expect(verifyTotp(secret, code, 165_000)).toBe(true)
    expect(verifyTotp(secret, code, 180_000)).toBe(false)
  })

  it('после сна устройства код сразу догоняет время', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-12-07T12:00:00+05:00') })
    store(order())
    open('/tickets/a-1')
    await act(() => vi.advanceTimersByTimeAsync(0))
    const before = qr()
    vi.setSystemTime(new Date('2026-12-07T15:00:00+05:00'))
    await act(() => vi.advanceTimersByTimeAsync(500))
    expect(qr()).not.toBe(before)
  })
})

describe('переключение', () => {
  it('билеты двух заказов одного события идут подряд', async () => {
    store(order({ quantity: 1, total: 6000 }), order({ id: 'b', quantity: 1, total: 5000 }))
    const user = open('/tickets/a-1')
    await user.click(await screen.findByRole('button', { name: 'Следующий билет' }))
    expect(await screen.findByText('2 из 2')).toBeInTheDocument()
    expect(path()).toBe('/tickets/b-1')
    expect(button('Следующий билет')).toBeDisabled()
  })

  it('фокус остаётся на карточке после переключения', async () => {
    store(order({ quantity: 3, total: 18000 }))
    const user = open('/tickets/a-1')
    await user.click(await screen.findByRole('button', { name: 'Следующий билет' }))
    await screen.findByText('2 из 3')
    expect(button('Следующий билет')).toHaveFocus()
  })
})

describe('при открытом экране', () => {
  it('на крайнем билете фокус переходит на соседнюю стрелку, карточка не перемонтируется', async () => {
    store(order())
    const user = open('/tickets/a-1')
    const next = await screen.findByRole('button', { name: 'Следующий билет' })
    const card = screen.getByRole('article')
    await user.click(next)
    expect(screen.queryByText('Загрузка…')).not.toBeInTheDocument()
    expect(screen.getByRole('article')).toBe(card)
    expect(button('Предыдущий билет')).toHaveFocus()
  })

  it.each([
    ['/tickets/a-1', 'В листе ожидания'],
    ['/tickets', 'В листе ожидания: 1'],
    ['/tickets/a-2/return', 'Вы получите'],
  ])('%s: после начала надпись пропадает сама', async (route, text) => {
    vi.useFakeTimers({ now: Date.parse(START) - 5_000 })
    store(order())
    await returnTicket('a-1')
    open(route)
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(screen.getByText(text)).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(5_500))
    expect(screen.queryByText(text)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Вернуть билет/ })).not.toBeInTheDocument()
  })
})

describe('возврат', () => {
  it('повторный и одновременный вызовы не меняют результат', async () => {
    store(order())
    await Promise.all([returnTicket('a-1'), returnTicket('a-1'), returnTicket('a-2')])
    await returnTicket('a-1')
    expect((await getTickets()).map((x) => x.status)).toEqual(['listed_for_return', 'listed_for_return'])
  })

  it('прямой адрес уже выставленного билета', async () => {
    store(order())
    await returnTicket('a-1')
    open('/tickets/a-1/return')
    expect(await screen.findByText('Билет уже в листе ожидания')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Вернуть билет' })).not.toBeInTheDocument()
  })

  it('все билеты выставлены: в списке нет «Вернуть билет»', async () => {
    store(order())
    await returnTicket('a-1')
    await returnTicket('a-2')
    open('/tickets')
    expect(await screen.findByText('В листе ожидания: 2')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /^Вернуть билет/ })).not.toBeInTheDocument()
  })

  it('«Оставить у себя» ничего не меняет', async () => {
    store(order())
    const user = open('/tickets/a-1/return')
    await user.click(await screen.findByRole('link', { name: 'Оставить у себя' }))
    expect(path()).toBe('/tickets')
    expect(localStorage.getItem('sahna.returns')).toBeNull()
  })

  it('хранилище не пишет: статус держится до перезагрузки', async () => {
    store(order())
    vi.resetModules()
    const api = await import('../src/api/tickets')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    await api.returnTicket('a-1')
    expect((await api.getTickets())[0].status).toBe('listed_for_return')
  })

  it('начало наступило на открытом экране: объясняется причина', async () => {
    store(order())
    const user = open('/tickets/a-1/return')
    await screen.findByText('Вы получите')
    vi.setSystemTime(new Date(START))
    await user.click(button('Вернуть билет'))
    await screen.findByRole('alert')
    expect(screen.getByText('Событие уже началось, вернуть билет нельзя')).toBeInTheDocument()
  })
})

describe('битые данные', () => {
  it.each(['{', 'null', '{"a-1":true}', '[1,null,{}]'])('sahna.returns = %s', async (raw) => {
    store(order())
    localStorage.setItem('sahna.returns', raw)
    expect((await getTickets()).map((x) => x.status)).toEqual(['active', 'active'])
    await returnTicket('a-1')
    expect(localStorage.getItem('sahna.returns')).toBe('["a-1"]')
  })

  it.each(['{', 'null', '{}', '[null,1,"x",{"id":"a"}]'])('sahna.orders = %s', async (raw) => {
    localStorage.setItem('sahna.orders', raw)
    open('/tickets/a-1')
    expect(await screen.findByText('Билет не найден')).toBeInTheDocument()
  })

  it.each([undefined, null, 0, -12000, 10001, 'много'])('сумма %s: вернуть нельзя', async (total) => {
    store(order({ total }))
    open('/tickets/a-1/return')
    expect(await screen.findByText('Этот билет нельзя вернуть')).toBeInTheDocument()
    await expect(returnTicket('a-1')).rejects.toThrow()
  })

  it('без суммы список не предлагает возврат', async () => {
    store(order({ total: undefined }))
    open('/tickets')
    await screen.findByRole('link', { name: /^Открыть/ })
    expect(screen.queryByRole('link', { name: /^Вернуть билет/ })).not.toBeInTheDocument()
  })

  // В приложении то же значение приходит из id заказа.
  it('слишком длинное значение не роняет QR', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<QrCode value={'x'.repeat(3000)} label="QR" />)).not.toThrow()
  })
})
