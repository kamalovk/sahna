// Крайние случаи создания события.
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Component, type ReactNode } from 'react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from '../src/App'
import { emptyDraft, loadDraft, saveDraft, validateDraft, type Draft } from '../src/api/drafts'
import { getEvents } from '../src/api/events'
import { createOrder, getRemainingTickets } from '../src/api/orders'
import { getPublishedEvents } from '../src/api/published'
import * as image from '../src/platform/image'

const valid: Draft = { ...emptyDraft, title: 'Мой вечер', date: '2026-12-09', time: '21:00', venue: 'Двор' }
const POSTER = 'data:image/jpeg;base64,AA'

const stored = {
  id: 'u1',
  title: 'Своё',
  venueName: 'Двор',
  startsAt: '2026-12-09T21:00:00+05:00',
  priceFrom: 6000,
  quantity: 50,
  categories: ['clubs'],
  art: 'rings',
}

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  render() {
    return this.state.failed ? <p>упал</p> : this.props.children
  }
}

let go: ReturnType<typeof useNavigate>
function Probe() {
  go = useNavigate()
  return <span data-testid="path">{useLocation().pathname}</span>
}
function open(...entries: string[]) {
  const view = render(
    <MemoryRouter initialEntries={entries}>
      <App />
      <Probe />
    </MemoryRouter>,
  )
  return { ...view, user: userEvent.setup() }
}
const path = () => screen.getByTestId('path').textContent
const button = (name: string | RegExp) => screen.getByRole('button', { name })

/** Хранилище с общей квотой в символах. */
function quota(limit: number) {
  const set = Storage.prototype.setItem
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    let used = 0
    for (let i = 0; i < this.length; i++) {
      const k = this.key(i)!
      if (k !== key) used += k.length + this.getItem(k)!.length
    }
    if (used + key.length + value.length > limit) throw new DOMException('full', 'QuotaExceededError')
    set.call(this, key, value)
  })
}

afterEach(() => {
  vi.restoreAllMocks()
  // сбрасывает и запасную копию черновика в памяти
  saveDraft(emptyDraft)
  localStorage.clear()
})

describe('валидация и даты', () => {
  it('пробелы вместо названия и места не принимаются', () => {
    expect(Object.keys(validateDraft({ ...valid, title: '  ', venue: ' ' }))).toEqual(['title', 'venue'])
  })

  it('«сегодня» считается по Казахстану; ровно текущая минута уже прошла', () => {
    vi.setSystemTime(new Date('2026-12-07T19:30:00Z')) // в Алматы 8 декабря 00:30
    expect(validateDraft({ ...valid, date: '2026-12-07' }).date).toBe('Дата уже прошла')
    expect(validateDraft({ ...valid, date: '2026-12-08', time: '00:30' }).time).toBe('Это время уже прошло')
    expect(validateDraft({ ...valid, date: '2026-12-08', time: '00:31' })).toEqual({})
  })

  it('несуществующая дата из черновика (31 февраля) не принимается', () => {
    expect(validateDraft({ ...valid, date: '2027-02-31' }).date).toBeDefined()
  })

  it('время истекло, пока были на шаге 2: публикации нет, показана ошибка', async () => {
    saveDraft({ ...valid, date: '2026-12-07', time: '12:01' })
    const { user } = open('/create/tickets')
    vi.setSystemTime(new Date('2026-12-07T12:02:00+05:00'))
    await user.click(button('Опубликовать'))
    expect(path()).toBe('/create')
    expect(screen.getByText('Это время уже прошло')).toBeInTheDocument()
    expect(getPublishedEvents()).toEqual([])
  })

  it('после возврата с ошибкой крестик «Закрыть» выходит из создания', async () => {
    const { user } = open('/', '/create/tickets')
    await user.click(button('Опубликовать'))
    await user.click(button('Закрыть'))
    expect(path()).toBe('/')
  })
})

describe('черновик', () => {
  it.each(['{', 'null', '5', '"x"', '[]', '{"price":-500,"quantity":75,"type":"zzz","poster":"http://x","title":5,"refund":"no"}'])(
    'битый черновик %s открывается со значениями по умолчанию',
    (raw) => {
      localStorage.setItem('sahna.draft', raw)
      expect(loadDraft()).toEqual(emptyDraft)
      open('/create/tickets')
      expect(button('Опубликовать')).toBeInTheDocument()
    },
  )

  it('все поля первого шага переживают перезагрузку', async () => {
    saveDraft({ ...valid, type: 'standup', poster: POSTER })
    open('/create')
    expect(screen.getByLabelText('Название')).toHaveValue('Мой вечер')
    expect(screen.getByLabelText('Дата')).toHaveValue('2026-12-09')
    expect(screen.getByLabelText('Начало')).toHaveValue('21:00')
    expect(screen.getByLabelText('Место')).toHaveValue('Двор')
    expect(button('Стендап')).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('постер', () => {
  function slowPoster() {
    let done!: (url: string) => void
    vi.spyOn(image, 'shrinkImage').mockReturnValue(new Promise((resolve) => (done = resolve)))
    return () => act(async () => done(POSTER))
  }
  const file = new File(['x'], 'a.png', { type: 'image/png' })

  it('картинка, дообработанная после «Далее», не затирает правки шага 2', async () => {
    saveDraft(valid)
    const finish = slowPoster()
    const { user } = open('/create')
    await user.upload(screen.getByLabelText('Добавить постер'), file)
    await user.click(button('Далее: билеты'))
    await user.click(button('Цена: больше'))
    await finish()
    expect(loadDraft().price).toBe(6500)
  })

  it('картинка, дообработанная после публикации, не воскрешает черновик', async () => {
    saveDraft(valid)
    const finish = slowPoster()
    const { user } = open('/create')
    await user.upload(screen.getByLabelText('Добавить постер'), file)
    await user.click(button('Далее: билеты'))
    await user.click(button('Опубликовать'))
    await finish()
    expect(localStorage.getItem('sahna.draft')).toBeNull()
  })

  it('большая картинка уменьшается до 960 по длинной стороне', async () => {
    const size: number[] = []
    vi.stubGlobal('Image', class { naturalWidth = 8000; naturalHeight = 6000; src = ''; decode = async () => {} })
    URL.createObjectURL = () => 'blob:x'
    URL.revokeObjectURL = () => {}
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect() {}, drawImage() {} } as never)
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (this: HTMLCanvasElement) {
      size.push(this.width, this.height)
      return POSTER
    })
    await image.shrinkImage(file)
    expect(size).toEqual([960, 720])
    vi.unstubAllGlobals()
  })

  it('черновик не помещается: предупреждение, шаг 2 всё помнит, без постера публикуется', async () => {
    saveDraft(valid)
    quota(2000)
    vi.spyOn(image, 'shrinkImage').mockResolvedValue(`data:image/jpeg;base64,${'A'.repeat(3000)}`)
    const { user } = open('/create')
    await user.upload(screen.getByLabelText('Добавить постер'), file)
    expect(await screen.findByRole('alert')).toHaveTextContent('Черновик не сохранился')
    await user.click(button('Далее: билеты'))
    await user.click(button('Опубликовать'))
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось опубликовать')
    expect(path()).toBe('/create/tickets')
    await user.click(button('Назад'))
    await user.click(button('Убрать постер'))
    await user.click(button('Далее: билеты'))
    await user.click(button('Опубликовать'))
    expect(getPublishedEvents()).toHaveLength(1)
  })

  it('постер, которому хватает места, публикуется (черновик не должен занимать место вдвое)', async () => {
    quota(5000)
    saveDraft({ ...valid, poster: `data:image/jpeg;base64,${'A'.repeat(3000)}` })
    const { user } = open('/create/tickets')
    await user.click(button('Опубликовать'))
    expect(getPublishedEvents()).toHaveLength(1)
  })


})

describe('публикация', () => {
  it('два нажатия подряд до перерисовки дают одно событие', () => {
    saveDraft(valid)
    open('/create/tickets')
    const publish = button('Опубликовать')
    act(() => {
      publish.click()
      publish.click()
    })
    expect(getPublishedEvents()).toHaveLength(1)
  })

  it('системное «назад» с нового события не ведёт в пустую форму', async () => {
    const { user } = open('/')
    act(() => void go('/create'))
    saveDraft(valid)
    act(() => void go('/create/tickets'))
    await user.click(button('Опубликовать'))
    await act(async () => void go(-1))
    expect(path()).toBe('/')
  })

  it('«Другое» видно во «Все»; ближайшее своё событие — большой карточкой', async () => {
    saveDraft({ ...valid, type: 'other', date: '2026-12-08' })
    const { user } = open('/create/tickets')
    await user.click(button('Опубликовать'))
    await act(async () => void go('/'))
    const links = await screen.findAllByRole('link', { name: /₸/ })
    expect(links[0]).toHaveTextContent('Мой вечер')
    expect(links[0]).toHaveTextContent(/от 6\s000/)
  })

  it('лимит выключен: продаётся не больше выпущенного', async () => {
    localStorage.setItem('sahna.events', JSON.stringify([{ ...stored, quantity: 50, noAccountLimit: true }]))
    const orders = Array.from({ length: 12 }, (_, i) => ({ id: `o${i}`, quantity: 4, event: { id: 'u1' } }))
    localStorage.setItem('sahna.orders', JSON.stringify(orders))
    expect(await getRemainingTickets('u1')).toBe(2)
    const { user } = open('/events/u1/checkout')
    await screen.findByRole('button', { name: /^Оплатить/ })
    await user.click(button('Билеты: больше'))
    expect(button(/^Оплатить/)).toHaveTextContent(/12\s000/)
  })
})

describe('битые sahna.events', () => {
  const put = (value: unknown) => localStorage.setItem('sahna.events', JSON.stringify(value))

  it.each(['{', '{}', 'null', '"x"', '[null,1,"a",{},[]]'])('%s не ломает афишу', async (raw) => {
    localStorage.setItem('sahna.events', raw)
    expect(await getEvents()).toHaveLength(3)
  })

  it.each([
    ['doorsAt', 'скоро'],
    ['genre', { a: 1 }],
    ['description', { a: 1 }],
  ])('мусор в %s не роняет экран события', async (key, value) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    put([{ ...stored, [key]: value }])
    render(
      <MemoryRouter initialEntries={['/events/u1']}>
        <Boundary>
          <App />
        </Boundary>
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { level: 1, name: 'Своё' })).toBeInTheDocument()
  })

  it('отрицательная цена отбрасывается', () => {
    put([{ ...stored, priceFrom: -500 }])
    expect(getPublishedEvents()).toEqual([])
  })

  it('публикация не стирает нечитаемое содержимое sahna.events', async () => {
    localStorage.setItem('sahna.events', '[{"id":"old"')
    saveDraft(valid)
    const { user } = open('/create/tickets')
    await user.click(button('Опубликовать'))
    await waitFor(() => expect(path()).toMatch(/events/))
    expect(localStorage.getItem('sahna.events')).toContain('"old"')
  })
})

// Последним: оставляет заказ в запасной копии в памяти модуля.
describe('квота и покупка', () => {
  it('если постеры заняли хранилище, оплата не должна «успешно» теряться', async () => {
    localStorage.setItem('sahna.events', JSON.stringify([{ ...stored, poster: 'data:image/jpeg;base64,' + 'A'.repeat(3000) }]))
    quota(localStorage.getItem('sahna.events')!.length + 50)
    await expect(createOrder({ eventId: 'u1', quantity: 1, paymentMethod: 'kaspi' })).rejects.toThrow()
  })})
