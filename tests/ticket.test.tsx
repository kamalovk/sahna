import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { totp as serverTotp } from '../server/src/totp'
import { getTickets, returnTicket } from '../src/api/tickets'
import { App } from '../src/App'
import { totp } from '../src/lib/totp'

const START = '2026-12-19T21:00:00+05:00'
const seed = (quantity = 2) =>
  localStorage.setItem(
    'sahna.orders',
    JSON.stringify([
      {
        id: 'a',
        quantity,
        total: 6000 * quantity,
        event: { id: '1', title: 'Тихий Океан', startsAt: START, venueName: 'Клуб «Полюс»', art: 'rings' },
      },
    ]),
  )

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
  vi.useRealTimers()
})

describe('код', () => {
  it('совпадает с серверным', () => {
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
    // Вектор из RFC 6238 (последние 6 цифр).
    expect(totp(secret, 29_000)).toBe(serverTotp(secret, 29_000))
    for (const time of [0, 59_000, 1_111_111_109_000, Date.parse(START), 20_000_000_000_000]) {
      expect(totp(secret, time)).toBe(serverTotp(secret, time))
    }
  })

  it('QR меняется раз в 15 секунд', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-12-07T12:00:00+05:00') })
    seed()
    open('/tickets/a-1')
    await act(() => vi.advanceTimersByTimeAsync(0))
    const first = qr()
    await act(() => vi.advanceTimersByTimeAsync(14_000))
    expect(qr()).toBe(first)
    await act(() => vi.advanceTimersByTimeAsync(1_000))
    expect(qr()).not.toBe(first)
  })
})

describe('билет и возврат', () => {
  it('переключает билеты, «Передать» неактивна, «назад» ведёт к списку', async () => {
    seed()
    const user = open('/tickets/a-1')
    expect(await screen.findByText('1 из 2')).toBeInTheDocument()
    expect(button('Передать')).toBeDisabled()
    expect(button('Предыдущий билет')).toBeDisabled()
    const first = qr()
    await user.click(button('Следующий билет'))
    expect(await screen.findByText('2 из 2')).toBeInTheDocument()
    expect(path()).toBe('/tickets/a-2')
    expect(qr()).not.toBe(first)
    await user.click(button('Назад'))
    expect(path()).toBe('/tickets')
  })

  it('возвращает выбранный билет; статус виден в списке и на билете', async () => {
    seed()
    const user = open('/tickets/a-2')
    await user.click(await screen.findByRole('link', { name: 'Вернуть билет' }))
    expect(await screen.findByText('6 000 ₸', { normalizer: (v) => v.replace(/\s/g, ' ') })).toBeInTheDocument()
    await user.click(button('Вернуть билет'))
    expect(await screen.findByText('В листе ожидания: 1')).toBeInTheDocument()
    expect((await getTickets()).map((x) => x.status)).toEqual(['active', 'listed_for_return'])
    expect(screen.getByRole('link', { name: /^Вернуть билет/ })).toHaveAttribute('href', '/tickets/a-1/return')
    await user.click(screen.getByRole('link', { name: /^Открыть/ }))
    await user.click(await screen.findByRole('button', { name: 'Следующий билет' }))
    expect(await screen.findByText('В листе ожидания')).toBeInTheDocument()
    expect(button('Снять с возврата')).toBeEnabled()
    expect(qr()).toContain('path')
  })

  it('после начала вернуть нельзя, выставленный снова обычный', async () => {
    seed(1)
    await returnTicket('a-1')
    vi.setSystemTime(new Date(START))
    expect((await getTickets())[0].status).toBe('active')
    await expect(returnTicket('a-1')).rejects.toThrow()
    open('/tickets/a-1/return')
    expect(await screen.findByText('Событие уже началось, вернуть билет нельзя')).toBeInTheDocument()
  })

  it('начало наступило, пока экран открыт', async () => {
    seed(1)
    const user = open('/tickets/a-1/return')
    await screen.findByText('Вы получите')
    vi.setSystemTime(new Date(START))
    await user.click(button('Вернуть билет'))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(localStorage.getItem('sahna.returns')).toBeNull()
  })

  it('чужой адрес', async () => {
    open('/tickets/nope')
    expect(await screen.findByText('Билет не найден')).toBeInTheDocument()
  })
})

describe('снятие с возврата', () => {
  it('возвращает обычный билет и кнопку «Вернуть билет»', async () => {
    seed()
    await returnTicket('a-1')
    const user = open('/tickets/a-1')
    await user.click(await screen.findByRole('button', { name: 'Снять с возврата' }))
    const link = await screen.findByRole('link', { name: 'Вернуть билет' })
    expect(link).toHaveFocus()
    expect(screen.queryByText('В листе ожидания')).not.toBeInTheDocument()
    expect((await getTickets())[0].status).toBe('active')
  })

  it('после начала события кнопки нет', async () => {
    seed()
    await returnTicket('a-1')
    vi.setSystemTime(new Date(START))
    open('/tickets/a-1')
    expect(await screen.findByText('1 из 2')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Снять с возврата' })).not.toBeInTheDocument()
  })
})
