import { render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from '../src/App'

function Path() {
  return <span data-testid="path">{useLocation().pathname}</span>
}

function open(path: string, Component = App) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Component />
      <Path />
    </MemoryRouter>,
  )
}

const path = () => screen.getByTestId('path').textContent
const heading = () => screen.getByRole('heading', { level: 1 }).textContent

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('маршруты из SPEC', () => {
  it.each([
    ['/login', 'sahna'],
    ['/search', 'Поиск'],
    ['/profile', 'Вы не вошли'],
    ['/', 'Что\u00A0идёт на\u00A0этой неделе'],
    ['/events/1/checkout', 'Оформление'],
    ['/tickets', 'Билеты'],
    ['/tickets/1', 'Мой билет'],
    ['/tickets/1/return', 'Вернуть билет'],
    ['/create', 'Новое событие'],
    ['/create/tickets', 'Билеты'],
  ])('%s', (route, title) => {
    open(route)
    expect(heading()).toBe(title)
    expect(path()).toBe(route)
  })

  it('/events/1', async () => {
    open('/events/1')
    expect(await screen.findByRole('heading', { level: 1, name: 'Тихий Океан' })).toBeInTheDocument()
    expect(path()).toBe('/events/1')
  })

  it('/login/code без номера ведёт на ввод номера', () => {
    open('/login/code')
    expect(path()).toBe('/login')
  })

  it('неизвестный адрес ведёт на афишу', () => {
    open('/nope')
    expect(path()).toBe('/')
    expect(heading()).toBe('Что\u00A0идёт на\u00A0этой неделе')
  })

  it('/dev/kit доступен в dev', async () => {
    open('/dev/kit')
    expect(await screen.findByRole('heading', { name: 'Компоненты' })).toBeInTheDocument()
  })

  it('/dev/kit вне dev перенаправляет на /', async () => {
    vi.stubEnv('DEV', false)
    vi.resetModules()
    // Роутер берётся из того же свежего графа модулей, что и App.
    const router = await import('react-router')
    const { App: ProdApp } = await import('../src/App')
    let current = ''
    const Spy = () => {
      current = router.useLocation().pathname
      return null
    }
    render(
      <router.MemoryRouter initialEntries={['/dev/kit']}>
        <ProdApp />
        <Spy />
      </router.MemoryRouter>,
    )
    expect(current).toBe('/')
    expect(screen.queryByText('Компоненты')).not.toBeInTheDocument()
  })
})
