import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { App } from '../src/App'

function Path() {
  return <span data-testid="path">{useLocation().pathname}</span>
}
const path = () => screen.getByTestId('path').textContent
const button = (name: string) => screen.getByRole('button', { name })

function open(entry: string) {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <App />
      <Path />
    </MemoryRouter>,
  )
  return userEvent.setup()
}
const pending = () =>
  localStorage.setItem('sahna.login', JSON.stringify({ phone: '7001234567', sentAt: Date.now() }))

beforeEach(() => localStorage.clear())

describe('прямое открытие: из сценария можно выйти кнопками приложения', () => {
  it('оформление: назад, назад — на афишу', async () => {
    const user = open('/events/1/checkout')
    await user.click(button('Назад'))
    expect(path()).toBe('/events/1')
    await user.click(await screen.findByRole('button', { name: 'Назад' }))
    expect(path()).toBe('/')
  })

  it('создание, шаг 2: назад, закрыть', async () => {
    const user = open('/create/tickets')
    await user.click(button('Назад'))
    expect(path()).toBe('/create')
    await user.click(button('Закрыть'))
    expect(path()).toBe('/')
  })

  it('код: назад, закрыть', async () => {
    pending()
    const user = open('/login/code')
    await user.click(button('Назад'))
    expect(path()).toBe('/login')
    await user.click(button('Закрыть'))
    expect(path()).toBe('/profile')
  })

  it('код: «Изменить номер», закрыть', async () => {
    pending()
    const user = open('/login/code')
    await user.click(screen.getByRole('link', { name: 'Изменить номер' }))
    await user.click(button('Закрыть'))
    expect(path()).toBe('/profile')
  })

  it('/login/code без номера: закрыть', async () => {
    const user = open('/login/code')
    expect(path()).toBe('/login')
    await user.click(button('Закрыть'))
    expect(path()).toBe('/profile')
  })
})
