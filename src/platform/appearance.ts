/** Цвет системной панели вокруг приложения (в вебе — meta theme-color). */
export function setSystemBarColor(color: string) {
  document
    .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    .forEach((meta) => (meta.content = color))
}

export function onSystemThemeChange(listener: () => void) {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', listener)
}
