export type ShareData = { title?: string; text?: string; url?: string }

/** unavailable — системного «поделиться» нет, запасной вариант решает вызывающий экран. */
export type ShareResult = 'shared' | 'cancelled' | 'unavailable'

/** Абсолютная ссылка на экран приложения. В обёртке здесь будет публичный домен. */
export function appUrl(path: string): string {
  const base = new URL(import.meta.env.BASE_URL, window.location.origin)
  return new URL(path.replace(/^\//, ''), base).href
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export async function share(data: ShareData): Promise<ShareResult> {
  if (!navigator.share) return 'unavailable'
  try {
    await navigator.share(data)
    return 'shared'
  } catch (error) {
    return error instanceof DOMException && error.name === 'AbortError' ? 'cancelled' : 'unavailable'
  }
}
