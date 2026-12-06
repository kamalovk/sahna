import type { Category, EventSummary } from '../api/events'

// Кавычки «», дефисы и прочая пунктуация при поиске не важны.
const normalize = (value: string) =>
  value
    // «й» и «ё» могут прийти составными (буква + знак).
    .normalize('NFC')
    .toLocaleLowerCase('ru')
    .replaceAll('ё', 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** Начавшееся событие считается прошедшим. */
export const isPast = (event: Pick<EventSummary, 'startsAt'>) =>
  Date.parse(event.startsAt) <= Date.now()

export type When = 'today' | 'tomorrow' | 'weekend'

// «2026-12-07» по Казахстану, а не по часовому поясу устройства.
const almatyDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Almaty' })

const DAY = 24 * 60 * 60 * 1000

/** Выходные — ближайшие суббота и воскресенье; в воскресенье это только сегодня. */
export function matchesWhen(event: Pick<EventSummary, 'startsAt'>, when: When) {
  const day = almatyDay.format(Date.parse(event.startsAt))
  const now = Date.now()
  if (when === 'today') return day === almatyDay.format(now)
  if (when === 'tomorrow') return day === almatyDay.format(now + DAY)
  const weekday = new Date(almatyDay.format(now)).getUTCDay()
  const offsets = weekday === 0 ? [0] : [6 - weekday, 7 - weekday]
  return offsets.some((offset) => day === almatyDay.format(now + offset * DAY))
}

/** Фильтр по категории и подстроке в названии или площадке; результат по дате начала. */
export function filterEvents(events: EventSummary[], category: Category | 'all', query: string) {
  const needle = normalize(query)
  return events
    .filter((event) => category === 'all' || event.categories.includes(category))
    .filter((event) => [event.title, event.venueName].some((v) => normalize(v).includes(needle)))
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
}
