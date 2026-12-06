// Быстрые даты поиска. Казахстан живёт по одному времени, UTC+5.
const OFFSET_MS = 5 * 3_600_000
const DAY_MS = 24 * 3_600_000

export const DATE_FILTERS = ['today', 'tomorrow', 'weekend'] as const
export type DateFilter = (typeof DATE_FILTERS)[number]

/** Полуинтервал [from, to) в миллисекундах. Выходные — суббота и воскресенье текущей недели. */
export function dateRange(filter: DateFilter, now: number): { from: number; to: number } {
  const today = Math.floor((now + OFFSET_MS) / DAY_MS) * DAY_MS - OFFSET_MS
  const weekday = new Date(today + OFFSET_MS).getUTCDay() // 0 — воскресенье
  if (filter === 'today') return { from: today, to: today + DAY_MS }
  if (filter === 'tomorrow') return { from: today + DAY_MS, to: today + 2 * DAY_MS }
  const saturday = today + (weekday === 0 ? -1 : 6 - weekday) * DAY_MS
  return { from: saturday, to: saturday + 2 * DAY_MS }
}
