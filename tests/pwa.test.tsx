import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { App } from '../src/App'
import { initInstall } from '../src/platform/install'
import { offerUpdate } from '../src/platform/updates'

const open = (entry: string) =>
  render(
    <MemoryRouter initialEntries={[entry]}>
      <App />
    </MemoryRouter>,
  )

describe('PWA', () => {
  it('предлагает установку по beforeinstallprompt и прячет после установки', async () => {
    initInstall()
    open('/profile')
    expect(screen.queryByText('Установить приложение')).not.toBeInTheDocument()
    const prompt = vi.fn(async () => {})
    act(() => {
      window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt }))
    })
    await userEvent.click(screen.getByRole('button', { name: 'Установить' }))
    expect(prompt).toHaveBeenCalledOnce()
    act(() => {
      window.dispatchEvent(new Event('appinstalled'))
    })
    expect(screen.queryByText('Установить приложение')).not.toBeInTheDocument()
  })

  it('о новой версии сообщает и обновляет только по нажатию', async () => {
    const apply = vi.fn()
    open('/profile')
    act(() => offerUpdate(apply))
    expect(apply).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Обновить' }))
    expect(apply).toHaveBeenCalledOnce()
    await userEvent.click(screen.getByRole('button', { name: 'Позже' }))
    expect(screen.queryByText('Доступна новая версия')).not.toBeInTheDocument()
    act(() => offerUpdate(null))
  })

  it.each(['/login', '/events/1/checkout'])('пометка «Демо» на %s', async (entry) => {
    open(entry)
    expect(await screen.findByText('Демо: билеты не продаются')).toBeInTheDocument()
  })
})
