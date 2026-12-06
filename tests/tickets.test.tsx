import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from '../src/App'
import { getRemainingTickets } from '../src/api/orders'
import { getTickets } from '../src/api/tickets'
import { t } from '../src/i18n'

const KEY = 'sahna.orders'
const HOUR = 3600_000
const START = '2026-12-19T21:00:00+05:00'

const event = (id = '1', title = 'Тихий Океан', startsAt = START) => ({
  id,
  title,
  startsAt,
  venueName: 'Клуб «Полюс»',
  art: 'rings',
})
const order = (id: string, quantity = 1, ev = event()) => ({
  id,
  quantity,
  total: 6000 * quantity,
  event: ev,
})
const seed = (...records: unknown[]) => localStorage.setItem(KEY, JSON.stringify(records))
const at = (offset: number) => vi.setSystemTime(new Date(Date.parse(START) + offset))

function Probe() {
  return <span data-testid="path">{useLocation().pathname}</span>
}
function open(entry = '/tickets') {
  const view = render(
    <StrictMode>
      <MemoryRouter initialEntries={[entry]}>
        <App />
        <Probe />
      </MemoryRouter>
    </StrictMode>,
  )
  return { ...view, user: userEvent.setup() }
}

const path = () => screen.getByTestId('path').textContent
const tab = (name: string) => screen.getByRole('tab', { name })
const upcoming = () => tab('Предстоящие')
const past = () => tab('Прошедшие')
const loaded = () => vi.waitFor(() => expect(screen.queryByText('Загрузка…')).toBeNull())
const titles = () => screen.queryAllByRole('heading', { level: 2 }).map((h) => h.textContent)
const link = (name: string | RegExp) => screen.queryByRole('link', { name })
const nav = () => screen.queryByRole('navigation', { name: 'Основная навигация' })

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('вкладки', () => {
  it('клик переключает выбор, список и подпись панели', async () => {
    seed(order('a', 1, event('1', 'Будущее')), order('b', 1, event('2', 'Былое', '2026-12-01T20:00:00+05:00')))
    const { user } = open()
    await loaded()
    expect(upcoming()).toHaveAttribute('aria-selected', 'true')
    expect(titles()).toEqual(['Будущее'])
    await user.click(past())
    expect(past()).toHaveAttribute('aria-selected', 'true')
    expect(upcoming()).toHaveAttribute('aria-selected', 'false')
    expect(titles()).toEqual(['Былое'])
    expect(screen.getByRole('tabpanel', { name: 'Прошедшие' })).toBeInTheDocument()
    expect(link(/^Открыть/)).toBeNull()
    expect(link(/^Вернуть/)).toBeNull()
  })

  it('стрелки переключают по кругу и переносят фокус, Tab уходит в панель', async () => {
    const { user } = open()
    await loaded()
    await user.tab()
    expect(upcoming()).toHaveFocus()
    for (const [key, target] of [
      ['{ArrowRight}', past],
      ['{ArrowRight}', upcoming],
      ['{ArrowLeft}', past],
      ['{ArrowLeft}', upcoming],
    ] as const) {
      await user.keyboard(key)
      expect(target()).toHaveFocus()
      expect(target()).toHaveAttribute('aria-selected', 'true')
      expect(target()).toHaveAttribute('tabindex', '0')
    }
    await user.tab()
    expect(screen.getByRole('tabpanel')).toHaveFocus()
    await user.tab({ shift: true })
    await user.keyboard('{ArrowRight}')
    await user.tab()
    await user.tab({ shift: true })
    expect(past()).toHaveFocus()
  })

  it('Enter и пробел активируют вкладку', async () => {
    const { user } = open()
    past().focus()
    await user.keyboard('{Enter}')
    expect(past()).toHaveAttribute('aria-selected', 'true')
    upcoming().focus()
    await user.keyboard(' ')
    expect(upcoming()).toHaveAttribute('aria-selected', 'true')
  })
})

describe('группировка и порядок', () => {
  it('заказы одного события складываются в одну карточку', async () => {
    seed(order('a', 2), order('b', 1))
    open()
    await loaded()
    expect(titles()).toEqual(['Тихий Океан'])
    expect(screen.getByText('3 билета · Танцпол')).toBeInTheDocument()
    expect(screen.getByText('Сб, 19 дек · 21:00 · Клуб «Полюс»')).toBeInTheDocument()
  })

  it('предстоящие: ближайшие первыми; прошедшие: недавние первыми', async () => {
    seed(
      order('a', 1, event('a', 'Позже', '2026-12-30T20:00:00+05:00')),
      order('b', 1, event('b', 'Давно', '2026-11-01T20:00:00+05:00')),
      order('c', 1, event('c', 'Скоро', '2026-12-08T20:00:00+05:00')),
      order('d', 1, event('d', 'Недавно', '2026-12-05T20:00:00+05:00')),
    )
    const { user } = open()
    await loaded()
    expect(titles()).toEqual(['Скоро', 'Позже'])
    await user.click(past())
    expect(titles()).toEqual(['Недавно', 'Давно'])
  })

  it('без типа билета разделитель не выводится', async () => {
    seed(order('a', 1, event('2')))
    open()
    expect(await screen.findByText('1 билет')).toBeInTheDocument()
  })
})

describe('начало события и граница 12 часов', () => {
  it.each([
    ['за 1 мс до начала', -1, 'upcoming', true],
    ['в момент начала', 0, 'upcoming', false],
    ['за 1 мс до 12 часов', 12 * HOUR - 1, 'upcoming', false],
    ['ровно 12 часов', 12 * HOUR, 'past', false],
    ['после 12 часов', 12 * HOUR + 1, 'past', false],
  ] as const)('%s', async (_, offset, where, canReturn) => {
    at(offset)
    seed(order('a'))
    const { user } = open()
    await loaded()
    expect(titles()).toHaveLength(where === 'upcoming' ? 1 : 0)
    expect(link(/^Вернуть билет/) !== null).toBe(canReturn)
    expect(link(/^Открыть/) !== null).toBe(where === 'upcoming')
    await user.click(past())
    expect(titles()).toHaveLength(where === 'past' ? 1 : 0)
  })
})

describe('склонение', () => {
  it.each([
    [1, 'билет'], [2, 'билета'], [4, 'билета'], [5, 'билетов'], [0, 'билетов'],
    [11, 'билетов'], [12, 'билетов'], [14, 'билетов'], [21, 'билет'], [22, 'билета'],
    [25, 'билетов'], [101, 'билет'], [111, 'билетов'], [112, 'билетов'], [122, 'билета'],
  ])('%i %s', (n, word) => {
    expect(t.tickets.count(n)).toBe(`${n} ${word}`)
  })

  it.each([[[1], '1 билет'], [[4], '4 билета'], [[4, 1], '5 билетов']])(
    'в карточке %j',
    async (quantities, text) => {
      seed(...quantities.map((q, i) => order(`o${i}`, q)))
      open()
      expect(await screen.findByText(`${text} · Танцпол`)).toBeInTheDocument()
    },
  )
})

describe('стабильные id', () => {
  it('id = заказ и место, не меняются при повторном чтении и новом заказе', async () => {
    seed(order('a', 2))
    expect((await getTickets()).map((x) => x.id)).toEqual(['a-1', 'a-2'])
    seed(order('a', 2), order('b', 1))
    expect((await getTickets()).map((x) => x.id)).toEqual(['a-1', 'a-2', 'b-1'])
  })

  it('ссылки карточки одинаковы после повторного открытия', async () => {
    seed(order('a', 2), order('b', 1))
    for (let i = 0; i < 2; i++) {
      const view = open()
      await loaded()
      expect(link('Открыть: Тихий Океан')).toHaveAttribute('href', '/tickets/a-1')
      expect(link('Вернуть билет: Тихий Океан')).toHaveAttribute('href', '/tickets/a-1/return')
      view.unmount()
    }
  })
})

describe('пустые состояния', () => {
  it('обе вкладки; переход на афишу только у предстоящих', async () => {
    const { user } = open()
    expect(await screen.findByText('Пока нет предстоящих билетов.')).toBeInTheDocument()
    await user.click(past())
    expect(screen.getByText('Прошедших событий пока нет.')).toBeInTheDocument()
    expect(link('На афишу')).toBeNull()
    await user.click(upcoming())
    await user.click(link('На афишу')!)
    expect(path()).toBe('/')
  })
})

describe('битые данные', () => {
  it.each(['{не json', '{"a":1}', 'null', '"строка"', '42', ''])('хранилище %j', async (raw) => {
    localStorage.setItem(KEY, raw)
    open()
    expect(await screen.findByText('Пока нет предстоящих билетов.')).toBeInTheDocument()
  })

  it('битые записи пропускаются, целая показывается, хранилище не переписывается', async () => {
    const good = order('good')
    const bad = (patch: object) => ({ ...order('bad'), ...patch })
    const badEvent = (patch: object) => bad({ event: { ...event('9', 'Битое'), ...patch } })
    seed(
      null, 1, 'x', [], {},
      bad({ id: '' }), bad({ id: 5 }), bad({ event: null }),
      bad({ quantity: 0 }), bad({ quantity: -1 }), bad({ quantity: 1.5 }),
      bad({ quantity: '2' }), bad({ quantity: 5 }), bad({ quantity: 1e9 }),
      badEvent({ id: 9 }), badEvent({ title: null }), badEvent({ venueName: 1 }),
      badEvent({ startsAt: 'вчера' }), badEvent({ startsAt: 0 }), badEvent({ art: 'star' }),
      good,
    )
    const before = localStorage.getItem(KEY)
    open()
    await loaded()
    expect(titles()).toEqual(['Тихий Океан'])
    expect(screen.getByText('1 билет · Танцпол')).toBeInTheDocument()
    expect(localStorage.getItem(KEY)).toBe(before)
  })

  it('недоступное хранилище даёт пустой список', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    open()
    expect(await screen.findByText('Пока нет предстоящих билетов.')).toBeInTheDocument()
  })

  it('дубль заказа по id показывается один раз', async () => {
    seed(order('a', 2), order('a', 2))
    expect(await getTickets()).toHaveLength(2)
    // Фиксация текущего поведения: лимит при этом считает дубль дважды.
    expect(await getRemainingTickets('1')).toBe(0)
  })
})

describe('переходы и TabBar', () => {
  it('«Открыть» ведёт на билет с TabBar', async () => {
    seed(order('a'))
    const { user } = open()
    await loaded()
    expect(within(nav()!).getByRole('link', { name: 'Билеты' })).toHaveAttribute('aria-current', 'page')
    await user.click(link(/^Открыть/)!)
    expect(path()).toBe('/tickets/a-1')
    expect(screen.getByRole('heading', { name: 'Мой билет' })).toBeInTheDocument()
    expect(nav()).not.toBeNull()
    await user.click(within(nav()!).getByRole('link', { name: 'Билеты' }))
    expect(path()).toBe('/tickets')
  })

  it('«Вернуть билет» ведёт на возврат без TabBar, «назад» к списку', async () => {
    seed(order('a'))
    const { user } = open()
    await loaded()
    await user.click(link(/^Вернуть/)!)
    expect(path()).toBe('/tickets/a-1/return')
    expect(nav()).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Назад' }))
    expect(path()).toBe('/tickets')
  })

  it('возврат по прямой ссылке: «назад» ведёт к списку', async () => {
    const { user } = open('/tickets/a-1/return')
    expect(nav()).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Назад' }))
    expect(path()).toBe('/tickets')
  })
})
