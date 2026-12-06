import { readFileSync } from 'node:fs'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DevKit } from '../src/pages/DevKit'
import { initTheme, setThemePreference } from '../src/theme/theme'
import { MemoryRouter } from 'react-router'

// Пути от корня проекта: vitest запускается из него.
const html = readFileSync('index.html', 'utf8')
const LIGHT = '#F5F4F0'
const DARK = '#111110'

// jsdom не применяет media queries, поэтому --bg имитируется по тем же правилам, что в tokens.css.
let systemDark = false
let systemListeners: Array<() => void> = []

const metas = () =>
  [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((m) => m.content)

function loadPage() {
  const parsed = new DOMParser().parseFromString(html, 'text/html')
  delete document.documentElement.dataset.theme
  document.head.innerHTML = [...parsed.querySelectorAll('meta[name="theme-color"]')]
    .map((m) => m.outerHTML)
    .join('')
  new Function(parsed.querySelector('script:not([src])')!.textContent!)()
}

beforeEach(() => {
  localStorage.clear()
  systemDark = false
  systemListeners = []
  vi.stubGlobal('matchMedia', () => ({
    addEventListener: (_: string, l: () => void) => systemListeners.push(l),
  }))
  vi.spyOn(window, 'getComputedStyle').mockImplementation(
    () =>
      ({
        getPropertyValue: () => {
          const manual = document.documentElement.dataset.theme
          return (manual ? manual === 'dark' : systemDark) ? DARK : LIGHT
        },
      }) as unknown as CSSStyleDeclaration,
  )
  loadPage()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('тема', () => {
  it.each([
    ['dark', DARK],
    ['light', LIGHT],
  ] as const)('%s: применяется, сохраняется, переживает перезагрузку', (theme, color) => {
    systemDark = theme === 'light' // ручной выбор противоположен системному
    setThemePreference(theme)
    expect(document.documentElement.dataset.theme).toBe(theme)
    expect(localStorage.getItem('sahna.theme')).toBe(theme)
    expect(metas()).toEqual([color, color])

    loadPage()
    expect(document.documentElement.dataset.theme).toBe(theme)
    initTheme()
    expect(metas()).toEqual([color, color])
  })

  it('system: убирает сохранённый выбор и берёт цвет системы', () => {
    systemDark = true
    setThemePreference('light')
    setThemePreference('system')
    expect(document.documentElement.dataset.theme).toBeUndefined()
    expect(localStorage.getItem('sahna.theme')).toBeNull()
    expect(metas()).toEqual([DARK, DARK])
  })

  it('смена системной темы обновляет theme-color, ручной выбор не перебивается', () => {
    initTheme()
    systemDark = true
    systemListeners.forEach((l) => l())
    expect(metas()).toEqual([DARK, DARK])
    setThemePreference('light')
    systemListeners.forEach((l) => l())
    expect(metas()).toEqual([LIGHT, LIGHT])
  })

  it('мусор в хранилище игнорируется', () => {
    localStorage.setItem('sahna.theme', 'blue')
    loadPage()
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })

  it('запрет хранилища не ломает переключение', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(() => setThemePreference('dark')).not.toThrow()
    expect(metas()).toEqual([DARK, DARK])
  })

  it('чипы на /dev/kit отражают и меняют выбор', async () => {
    const user = userEvent.setup()
    act(() => setThemePreference('system'))
    render(
      <MemoryRouter>
        <DevKit />
      </MemoryRouter>,
    )
    const dark = screen.getByRole('button', { name: 'Тёмная' })
    await user.click(dark)
    expect(dark).toHaveAttribute('aria-pressed', 'true')
    expect(localStorage.getItem('sahna.theme')).toBe('dark')
  })

  it('значения theme-color и --bg совпадают с SPEC', () => {
    const css = readFileSync('src/styles/tokens.css', 'utf8')
    expect([...css.matchAll(/--bg:\s*(#\w+)/g)].map((m) => m[1])).toEqual([LIGHT, DARK, DARK])
    expect(html).toContain(`(prefers-color-scheme: light)" content="${LIGHT}"`)
    expect(html).toContain(`(prefers-color-scheme: dark)" content="${DARK}"`)
  })

  it('оба блока тёмной темы в tokens.css одинаковы', () => {
    const css = readFileSync('src/styles/tokens.css', 'utf8')
    const decls = (selector: string) => {
      const from = css.indexOf(selector)
      expect(from).toBeGreaterThan(-1)
      const body = css.slice(css.indexOf('{', from) + 1, css.indexOf('}', from))
      return body.split(';').map((s) => s.trim()).filter(Boolean)
    }
    expect(decls(":root[data-theme='dark']")).toEqual(decls(":root:not([data-theme='light'])"))
  })
})
