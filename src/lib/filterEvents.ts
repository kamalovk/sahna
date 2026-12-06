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

/** Фильтр по категории и подстроке в названии или площадке; результат по дате начала. */
export function filterEvents(events: EventSummary[], category: Category | 'all', query: string) {
  const needle = normalize(query)
  return events
    .filter((event) => category === 'all' || event.categories.includes(category))
    .filter((event) => [event.title, event.venueName].some((v) => normalize(v).includes(needle)))
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
}
