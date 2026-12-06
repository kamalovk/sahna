import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../src/App'
import * as api from '../src/api/events'
import { mockEvents } from '../src/api/mocks'

const N = ' '
const URL1 = `${window.location.origin}/events/1`
const base: api.EventDetails = { ...mockEvents[0], city: 'Алматы', address: '[АДРЕС]' }

let goBack: () => void
function Probe() {
  const navigate = useNavigate()
  goBack = () => navigate(-1)
  return <span data-testid="path">{useLocation().pathname}</span>
}

function open(...entries: string[]) {
  render(
    <MemoryRouter initialEntries={entries}>
      <App />
      <Probe />
    </MemoryRouter>,
  )
  return userEvent.setup()
}

const path = () => screen.getByTestId('path').textContent
const title = (name = 'Тихий Океан') => screen.findByRole('heading', { level: 1, name })
const button = (name: string) => screen.getByRole('button', { name })
const text = () => screen.getByRole('main').textContent

function setNavigator(key: 'share' | 'clipboard', value: unknown) {
  Object.defineProperty(navigator, key, { value, configurable: true })
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'share')
  Reflect.deleteProperty(navigator, 'clipboard')
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('содержимое', () => {
  it('полное событие', async () => {
    open('/events/1')
    await title()
    for (const part of [
      'Электроника · Live',
      '18+',
      'Суббота, 19 декабря · 21:00',
      'Двери в 20:00',
      'Клуб «Полюс»',
      'Алматы · [АДРЕС]',
      'Живой электронный сет и свет.',
      'Не можете пойти?',
      'Верните билет по номиналу — его купит следующий из листа ожидания.',
    ])
      expect(text()).toContain(part)
    expect(screen.getByText(`6${N}000${N}₸`, { normalizer: (s) => s })).toBeInTheDocument()
    expect(screen.getByText('сборы включены')).toBeInTheDocument()
    expect(button('Назад')).toBeInTheDocument()
    expect(button('Поделиться')).toBeInTheDocument()
    expect(document.querySelector('pattern')).toBeNull()
  })

  it.each(['2', '3'])('событие %s без подробностей: пустых блоков нет', async (id) => {
    open(`/events/${id}`)
    await title(mockEvents.find((e) => e.id === id)!.title)
    expect(text()).not.toMatch(/Двери|\d\+|Электроника|undefined|null/)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.previousElementSibling).toBeNull() // нет контейнера чипов
    expect(screen.getByRole('main').querySelector('p')).toBeNull() // нет описания
    expect(text()).toContain('Не можете пойти?')
  })

  it.each([
    [{ genre: 'Жанр' }, 'Жанр'],
    [{ ageLimit: 16 }, '16+'],
    [{ ageLimit: 0 }, '0+'],
  ])('только один чип: %j', async (extra, chip) => {
    vi.spyOn(api, 'getEvent').mockResolvedValue({ ...base, ...extra })
    open('/events/1')
    const h1 = await title()
    expect(h1.previousElementSibling!.children).toHaveLength(1)
    expect(h1.previousElementSibling).toHaveTextContent(chip)
  })

  it('открывается с верха страницы', async () => {
    document.documentElement.scrollTop = 500
    open('/events/1')
    await title()
    expect(document.documentElement.scrollTop).toBe(0)
  })
})

describe('состояния', () => {
  it.each(['999', 'abc'])('не найдено: %s', async (id) => {
    const user = open(`/events/${id}`)
    await title('Событие не найдено')
    expect(screen.getByText('Возможно, ссылка устарела.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Купить билет' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Поделиться' })).toBeNull()
    expect(button('Назад')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'На афишу' }))
    expect(path()).toBe('/')
  })

  it('загрузка, ошибка, повторная ошибка, успех', async () => {
    let fail!: () => void
    const spy = vi
      .spyOn(api, 'getEvent')
      .mockImplementationOnce(() => new Promise((_, reject) => (fail = () => reject(new Error()))))
      .mockRejectedValueOnce(new Error())
      .mockResolvedValue(base)
    const user = open('/events/1')
    expect(screen.getByRole('status')).toHaveTextContent('Загрузка…')
    expect(button('Назад')).toBeInTheDocument()
    await act(async () => fail())
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось загрузить событие.')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(button('Назад')).toBeInTheDocument()
    await user.click(button('Повторить'))
    await user.click(await screen.findByRole('button', { name: 'Повторить' }))
    await title()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(spy.mock.calls).toEqual([['1'], ['1'], ['1']])
  })
})

describe('назад', () => {
  it('из приложения: возврат на афишу по истории', async () => {
    const user = open('/tickets', '/')
    // initialEntries открывает последний адрес
    await user.click(await screen.findByRole('link', { name: /Тихий Океан/ }))
    await title()
    await user.click(button('Назад'))
    expect(path()).toBe('/')
  })

  it('из приложения: возвращает на предыдущий экран, а не всегда на афишу', async () => {
    const user = open('/events/999')
    await user.click(await screen.findByRole('link', { name: 'На афишу' }))
    await user.click(await screen.findByRole('link', { name: /Джаз/ }))
    await title('Джаз в подвале')
    await user.click(button('Назад'))
    expect(path()).toBe('/')
    act(() => goBack())
    expect(path()).toBe('/events/999')
  })

  it.each(['/events/1', '/events/999'])('прямая ссылка %s: на афишу с заменой', async (url) => {
    const user = open(url)
    await screen.findByRole('heading', { level: 1 })
    await user.click(button('Назад'))
    expect(path()).toBe('/')
    act(() => goBack())
    expect(path()).toBe('/')
  })
})

describe('купить', () => {
  it.each(['1', '2', '3'])('ведёт на оформление события %s', async (id) => {
    const user = open(`/events/${id}`)
    await user.click(await screen.findByRole('link', { name: 'Купить билет' }))
    expect(path()).toBe(`/events/${id}/checkout`)
  })
})

describe('поделиться', () => {
  const writeText = vi.fn()
  beforeEach(() => {
    writeText.mockReset().mockResolvedValue(undefined)
  })

  async function ready() {
    open('/events/1')
    await title()
    vi.useFakeTimers()
    setNavigator('clipboard', { writeText })
  }
  const press = () => act(async () => void fireEvent.click(button('Поделиться')))
  const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
  const notice = () => screen.getByRole('status').textContent

  it.each([
    ['успех', () => Promise.resolve()],
    ['отмена', () => Promise.reject(new DOMException('', 'AbortError'))],
  ])('системное окно, %s: без копирования и уведомления', async (_, impl) => {
    const share = vi.fn(impl)
    setNavigator('share', share)
    await ready()
    await press()
    expect(share).toHaveBeenCalledWith({ title: 'Тихий Океан', url: URL1 })
    expect(writeText).not.toHaveBeenCalled()
    expect(notice()).toBe('')
  })

  it.each([
    ['нет navigator.share', undefined],
    ['share упал', () => Promise.reject(new DOMException('', 'NotAllowedError'))],
  ])('%s: ссылка копируется', async (_, share) => {
    setNavigator('share', share)
    await ready()
    await press()
    expect(writeText).toHaveBeenCalledWith(URL1)
    expect(notice()).toBe('Ссылка скопирована')
    await wait(2999)
    expect(notice()).toBe('Ссылка скопирована')
    await wait(1)
    expect(notice()).toBe('')
  })

  it.each([
    ['запись отклонена', { writeText: () => Promise.reject(new Error()) }],
    ['буфера нет', undefined],
  ])('%s: сообщение о неудаче, потом исчезает', async (_, clipboard) => {
    await ready()
    setNavigator('clipboard', clipboard)
    await press()
    expect(notice()).toBe('Не удалось поделиться')
    await wait(3000)
    expect(notice()).toBe('')
  })

  it('повторное нажатие продлевает уведомление на полные 3 с', async () => {
    await ready()
    await press()
    await wait(2000)
    await press()
    await wait(2999)
    expect(notice()).toBe('Ссылка скопирована')
    await wait(1)
    expect(notice()).toBe('')
  })

  it('пока окно открыто, нажатия игнорируются; после закрытия работают', async () => {
    let close!: () => void
    const share = vi.fn(() => new Promise<void>((resolve) => (close = resolve)))
    setNavigator('share', share)
    await ready()
    await press()
    await press()
    await press()
    expect(share).toHaveBeenCalledTimes(1)
    await act(async () => close())
    await press()
    expect(share).toHaveBeenCalledTimes(2)
  })
})

describe('большая карточка афиши', () => {
  // Порядок в ответе намеренно не по дате.
  const events = mockEvents
  const cards = () =>
    screen.queryAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/events/'))

  function check(expected: string[]) {
    expect(cards().map((a) => a.getAttribute('href')!.split('/')[2])).toEqual(expected)
    // «от» и орнамент только на первой.
    expect(cards().map((a) => /от \d/.test(a.textContent!))).toEqual(expected.map((_, i) => !i))
    expect(cards().map((a) => !!a.querySelector('pattern'))).toEqual(expected.map((_, i) => !i))
    expect(document.querySelectorAll('pattern')).toHaveLength(expected.length ? 1 : 0)
    const fill = cards()[0]?.querySelector('rect[fill^="url("]')?.getAttribute('fill')
    if (expected.length)
      expect(fill).toBe(`url(#${cards()[0].querySelector('pattern')!.id})`)
  }

  it('после чипов, поиска и сброса', async () => {
    vi.spyOn(api, 'getEvents').mockResolvedValue([...events])
    const user = open('/')
    await screen.findByRole('link', { name: /Тихий Океан/ })
    const chip = (name: string) =>
      user.click(within(screen.getByRole('group')).getByRole('button', { name }))
    check(['2', '3', '1'])
    await chip('Музыка')
    check(['3', '1'])
    await chip('Клубы')
    check(['1'])
    await chip('Стендап')
    check(['2'])
    await chip('Театр')
    check([])
    await chip('Все')
    await user.type(screen.getByRole('searchbox'), 'по')
    check(['3', '1'])
    await user.clear(screen.getByRole('searchbox'))
    check(['2', '3', '1'])
  })

  it('ближайшее по моменту времени при разных смещениях', async () => {
    vi.spyOn(api, 'getEvents').mockResolvedValue([
      { ...events[0], startsAt: '2026-12-19T23:00:00+05:00' },
      { ...events[1], startsAt: '2026-12-19T19:00:00Z' },
    ])
    open('/')
    await screen.findByRole('link', { name: /Тихий Океан/ })
    check(['1', '2'])
  })
})
