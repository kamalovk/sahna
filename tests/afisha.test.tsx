import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from '../src/App'
import * as api from '../src/api/events'
import { mockEvents } from '../src/api/mocks'
import { formatEventDate } from '../src/lib/format'

const N = ' '
const ALL = ['1', '2', '3']

afterEach(() => vi.restoreAllMocks())

async function open() {
  const user = userEvent.setup()
  render(
    <MemoryRouter>
      <App />
    </MemoryRouter>,
  )
  await screen.findByRole('link', { name: /Тихий Океан/ })
  return user
}

const cards = () =>
  screen.queryAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/events/'))
const ids = () => cards().map((a) => a.getAttribute('href')!.split('/')[2])
const search = () => screen.getByRole('searchbox', { name: 'Поиск' })
const chip = (name: string) =>
  within(screen.getByRole('group', { name: 'Категории' })).getByRole('button', { name })

describe('поиск', () => {
  it.each([
    ['тИхИй ОКЕАН', ['1']],
    ['клуб полюс', ['1']],
    ['«Полюс»', ['1']],
    ['"двор"', ['2']],
    ['подвал 12', ['3']],
    ['  джаз,   в... подвале! ', ['3']],
    ['открытый-микрофон', ['2']],
    ['открытыи', []],
  ])('%j', async (query, expected) => {
    const user = await open()
    await user.type(search(), query)
    expect(ids()).toEqual(expected)
  })

  it.each([
    ['Ёлка', 'елка'],
    ['Елка', 'ЁЛКА'],
  ])('ё/е: название %s, запрос %s', async (title, query) => {
    vi.spyOn(api, 'getEvents').mockResolvedValue([{ ...mockEvents[0], title }])
    const user = userEvent.setup()
    render(<MemoryRouter><App /></MemoryRouter>)
    await screen.findByRole('link', { name: new RegExp(title) })
    await user.type(search(), query)
    expect(ids()).toEqual(['1'])
  })
})

describe('чипы', () => {
  it.each([
    ['Все', ALL],
    ['Музыка', ['1', '3']],
    ['Клубы', ['1']],
    ['Стендап', ['2']],
    ['Театр', []],
  ])('%s', async (name, expected) => {
    const user = await open()
    await user.click(chip(name))
    expect([...ids()].sort()).toEqual(expected)
    expect(chip(name)).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1)
  })

  it('сочетаются с поиском, пустой результат и сброс', async () => {
    const user = await open()
    await user.click(chip('Музыка'))
    await user.type(search(), 'подвал')
    expect(ids()).toEqual(['3'])
    await user.click(chip('Стендап'))
    expect(ids()).toEqual([])
    expect(screen.getByRole('status')).toHaveTextContent('Ничего не нашлось')
    await user.click(screen.getByRole('button', { name: 'Сбросить фильтры' }))
    expect(search()).toHaveValue('')
    expect(chip('Все')).toHaveAttribute('aria-pressed', 'true')
    expect([...ids()].sort()).toEqual(ALL)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })
})

describe('загрузка и ошибка', () => {
  it('загрузка, ошибка, повторная ошибка, успех', async () => {
    let fail!: () => void
    const spy = vi
      .spyOn(api, 'getEvents')
      .mockImplementationOnce(() => new Promise((_, reject) => (fail = () => reject(new Error()))))
      .mockRejectedValueOnce(new Error())
      .mockResolvedValue(mockEvents)
    const user = userEvent.setup()
    render(<MemoryRouter><App /></MemoryRouter>)
    expect(screen.getByRole('status')).toHaveTextContent('Загрузка…')
    expect(screen.queryByText('Ничего не нашлось')).not.toBeInTheDocument()
    fail()
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить афишу.')
    await user.click(screen.getByRole('button', { name: 'Повторить' }))
    await user.click(await screen.findByRole('button', { name: 'Повторить' }))
    expect(await screen.findByRole('link', { name: /Тихий Океан/ })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(spy).toHaveBeenCalledTimes(3)
  })
})

describe('карточки', () => {
  it('цены, даты и порядок', async () => {
    await open()
    // Большая карточка — ближайшее по дате, остальные следом по порядку.
    expect(ids()).toEqual(['2', '3', '1'])
    const text = cards().map((a) => a.textContent)
    expect(text[0]).toContain('Пт, 11 дек · 20:00')
    expect(text[0]).toContain(`от 2${N}500${N}₸`)
    expect(text[1]).toContain('Вс, 13 дек · «Подвал 12»')
    expect(text[1]).toContain(`4${N}000${N}₸`)
    expect(text[2]).toContain('Сб, 19 дек · Клуб «Полюс»')
    expect(text[2]).toContain(`6${N}000${N}₸`)
  })

  it.each([
    ['2026-12-19T16:00:00Z', 'Сб, 19 дек', '21:00'],
    ['2026-12-31T19:00:00Z', 'Пт, 1 янв', '00:00'],
    ['2026-12-31T18:59:00Z', 'Чт, 31 дек', '23:59'],
    ['2026-12-19T21:00:00-05:00', 'Вс, 20 дек', '07:00'],
  ])('время Алматы: %s', (iso, date, time) => {
    expect(formatEventDate(iso)).toEqual({ date, time })
  })

  it.each(ALL)('ссылка на событие %s открывает его маршрут', async (id) => {
    const user = await open()
    await user.click(cards().find((a) => a.getAttribute('href') === `/events/${id}`)!)
    const title = mockEvents.find((event) => event.id === id)!.title
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
  })
})
