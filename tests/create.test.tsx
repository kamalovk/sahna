import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from '../src/App'
import * as image from '../src/platform/image'

const N = '\u00A0'

function Path() {
  return <span data-testid="path">{useLocation().pathname}</span>
}

function open(path: string) {
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <App />
      <Path />
    </MemoryRouter>,
  )
  return { ...view, user: userEvent.setup() }
}

const path = () => screen.getByTestId('path').textContent
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(field('Название'), 'Мой вечер')
  await user.type(field('Дата'), '2026-12-09')
  await user.type(field('Начало'), '21:00')
  await user.type(field('Место'), 'Двор')
}

async function publish(toggles: string[] = []) {
  const { user } = open('/create')
  await fill(user)
  await user.click(button('Далее: билеты'))
  for (const name of toggles) await user.click(screen.getByRole('switch', { name }))
  await user.click(button('Опубликовать'))
  await screen.findByRole('heading', { level: 1, name: 'Мой вечер' })
  return user
}

async function buy(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('link', { name: 'Купить билет' }))
  await user.click(await screen.findByRole('button', { name: /^Оплатить/ }))
  await waitFor(() => expect(path()).toBe('/tickets'), { timeout: 2000 })
}

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('создание события', () => {
  it('пустые поля и прошедшая дата не пускают дальше', async () => {
    const { user } = open('/create')
    await user.click(button('Далее: билеты'))
    expect(path()).toBe('/create')
    expect(field('Название')).toHaveAccessibleDescription('Введите название')
    expect(field('Название')).toHaveFocus()
    await fill(user)
    await user.clear(field('Дата'))
    await user.type(field('Дата'), '2026-12-06')
    await user.click(button('Далее: билеты'))
    expect(field('Дата')).toHaveAccessibleDescription('Дата уже прошла')
    // сегодня, но раньше текущего времени (12:00)
    await user.clear(field('Дата'))
    await user.type(field('Дата'), '2026-12-07')
    await user.clear(field('Начало'))
    await user.type(field('Начало'), '11:00')
    await user.click(button('Далее: билеты'))
    expect(field('Начало')).toHaveAccessibleDescription('Это время уже прошло')
    expect(path()).toBe('/create')
  })

  it('прямой переход на шаг 2: публикация возвращает к полям', async () => {
    const { user } = open('/create/tickets')
    await user.click(button('Опубликовать'))
    expect(path()).toBe('/create')
    expect(screen.getByText('Укажите место')).toBeInTheDocument()
  })

  it('шаги, минимумы, сумма, комиссия; черновик переживает перезагрузку', async () => {
    const first = open('/create/tickets')
    const { user } = first
    const [price, quantity] = [...document.querySelectorAll('output')]
    expect(screen.getByText(`1${N}200${N}000${N}₸`, { normalizer: (v) => v })).toBeInTheDocument()
    for (let i = 0; i < 20; i++) await user.click(button('Цена: меньше'))
    for (let i = 0; i < 6; i++) await user.click(button('Количество: меньше'))
    expect(price.textContent).toBe(`500${N}₸`)
    expect(quantity.textContent).toBe('50')
    expect(screen.getByText(/Комиссия Sahna: 1\s%/)).toBeInTheDocument()
    expect(button('+ Добавить тип билета')).toBeDisabled()
    await user.click(screen.getByRole('switch', { name: 'Возврат по номиналу' }))
    await user.click(button('Черновик'))
    expect(path()).toBe('/')
    first.unmount()
    open('/create/tickets')
    expect(document.querySelector('output')!.textContent).toBe(`500${N}₸`)
    expect(screen.getByRole('switch', { name: 'Возврат по номиналу' })).not.toBeChecked()
  })

  it('постер уменьшается, сохраняется и убирается', async () => {
    const shrink = vi.spyOn(image, 'shrinkImage').mockResolvedValue('data:image/jpeg;base64,AA')
    const first = open('/create')
    await first.user.upload(field('Добавить постер'), new File(['x'], 'a.png', { type: 'image/png' }))
    expect(shrink).toHaveBeenCalled()
    first.unmount()
    const { user } = open('/create')
    expect(document.querySelector('img')).toHaveAttribute('src', 'data:image/jpeg;base64,AA')
    await user.click(button('Убрать постер'))
    expect(document.querySelector('img')).toBeNull()
  })

  it('опубликованное событие есть на афише и покупается; лимит 4 и возврат', async () => {
    const user = await publish()
    await buy(user)
    expect(await screen.findByRole('link', { name: /Вернуть билет/ })).toBeInTheDocument()
    expect(screen.getByText('2 билета · Танцпол')).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Афиша' }))
    await user.click(await screen.findByRole('link', { name: /Мой вечер/ }))
    await buy(user)
    await user.click(screen.getByRole('link', { name: 'Афиша' }))
    await user.click(await screen.findByRole('link', { name: /Мой вечер/ }))
    await user.click(await screen.findByRole('link', { name: 'Купить билет' }))
    await screen.findByRole('heading', { name: 'Лимит билетов исчерпан' })
    expect(localStorage.getItem('sahna.draft')).toBeNull()
  })

  it('переключатели выключены: нет возврата и лимита на аккаунт', async () => {
    const user = await publish(['Возврат по номиналу', 'До 4 билетов в одни руки'])
    expect(screen.queryByText('Не можете пойти?')).toBeNull()
    await buy(user)
    await screen.findByRole('link', { name: /Открыть/ })
    expect(screen.queryByRole('link', { name: /Вернуть билет/ })).toBeNull()
    await user.click(screen.getByRole('link', { name: 'Афиша' }))
    await user.click(await screen.findByRole('link', { name: /Мой вечер/ }))
    await buy(user)
    await user.click(screen.getByRole('link', { name: 'Афиша' }))
    await user.click(await screen.findByRole('link', { name: /Мой вечер/ }))
    await user.click(await screen.findByRole('link', { name: 'Купить билет' }))
    expect(await screen.findByText('До 4 за одну покупку')).toBeInTheDocument()
  })
})
