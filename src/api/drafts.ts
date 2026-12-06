// Черновик события (один на устройство) и его публикация.
import { t } from '../i18n'
import { storage } from '../platform/storage'
import { addPublishedEvent } from './published'
import type { Category, EventSummary } from './types'

export const eventTypes = ['party', 'concert', 'standup', 'other'] as const
export type EventType = (typeof eventTypes)[number]

export const PRICE_STEP = 500
export const QUANTITY_STEP = 50

export type Draft = {
  title: string
  type: EventType
  /** YYYY-MM-DD, как отдаёт поле даты. */
  date: string
  /** HH:MM. */
  time: string
  venue: string
  /** Уменьшенная картинка, data URL. */
  poster?: string
  price: number
  quantity: number
  refund: boolean
  limit: boolean
}

export const emptyDraft: Draft = {
  title: '',
  type: 'party',
  date: '',
  time: '',
  venue: '',
  price: 6000,
  quantity: 200,
  refund: true,
  limit: true,
}

const KEY = 'sahna.draft'

// Запасная копия на случай, когда записать не удалось: черновик живёт до перезагрузки.
let unsaved: Draft | null = null

const text = (value: unknown) => (typeof value === 'string' ? value : '')
const flag = (value: unknown) => (typeof value === 'boolean' ? value : true)
const stepped = (value: unknown, step: number, fallback: number) =>
  Number.isInteger(value) && (value as number) >= step && (value as number) % step === 0
    ? (value as number)
    : fallback

export function loadDraft(): Draft {
  if (unsaved) return unsaved
  try {
    const value = JSON.parse(storage.get(KEY) ?? 'null') as Record<string, unknown> | null
    if (!value) return emptyDraft
    return {
      title: text(value.title),
      type: eventTypes.find((type) => type === value.type) ?? emptyDraft.type,
      date: text(value.date),
      time: text(value.time),
      venue: text(value.venue),
      poster: text(value.poster).startsWith('data:image/') ? text(value.poster) : undefined,
      price: stepped(value.price, PRICE_STEP, emptyDraft.price),
      quantity: stepped(value.quantity, QUANTITY_STEP, emptyDraft.quantity),
      refund: flag(value.refund),
      limit: flag(value.limit),
    }
  } catch {
    return emptyDraft
  }
}

/** false — записать не удалось. */
export function saveDraft(draft: Draft): boolean {
  const saved = storage.set(KEY, JSON.stringify(draft))
  unsaved = saved ? null : draft
  return saved
}

// Картинка обрабатывается не мгновенно: результат принимается, только если за это время
// не выбрали другую, не убрали постер и не опубликовали черновик.
let posterTicket = 0

/** Начинает выбор постера; возвращённая функция говорит, актуален ли он ещё. */
export function claimPoster() {
  const ticket = ++posterTicket
  return () => ticket === posterTicket
}

function clearDraft() {
  unsaved = null
  storage.remove(KEY)
}

// Казахстан целиком в UTC+5.
const OFFSET = '+05:00'
const OFFSET_MS = 5 * 60 * 60 * 1000

/** Сегодняшняя дата в Казахстане, YYYY-MM-DD. */
export const today = () => new Date(Date.now() + OFFSET_MS).toISOString().slice(0, 10)

const startsAt = ({ date, time }: Draft) => `${date}T${time}:00${OFFSET}`

/** false и для несуществующих дат вроде 31 февраля. */
function isDate(date: string) {
  const parsed = new Date(`${date}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
}

export type DraftErrors = Partial<Record<'title' | 'date' | 'time' | 'venue', string>>

export function validateDraft(draft: Draft): DraftErrors {
  const e = t.create.errors
  const errors: DraftErrors = {}
  if (!draft.title.trim()) errors.title = e.title
  if (!draft.venue.trim()) errors.venue = e.venue
  if (!isDate(draft.date)) errors.date = e.date
  else if (draft.date < today()) errors.date = e.pastDate
  if (!/^\d{2}:\d{2}$/.test(draft.time)) errors.time = e.time
  else if (!errors.date) {
    const start = Date.parse(startsAt(draft))
    if (Number.isNaN(start)) errors.date = e.date
    else if (start <= Date.now()) errors.time = e.pastTime
  }
  return errors
}

const looks: Record<EventType, { categories: Category[]; art: EventSummary['art'] }> = {
  party: { categories: ['clubs'], art: 'rings' },
  concert: { categories: ['music'], art: 'circles' },
  standup: { categories: ['standup'], art: 'triangle' },
  other: { categories: [], art: 'rings' },
}

/** Публикует черновик и очищает его. Возвращает id события или null, если сохранить не удалось. */
export function publishDraft(draft: Draft): string | null {
  if (Object.keys(validateDraft(draft)).length > 0) return null
  const id = `u${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  // Сначала освобождаем место черновика: постеру не нужно помещаться дважды.
  storage.remove(KEY)
  const added = addPublishedEvent({
    id,
    title: draft.title.trim(),
    venueName: draft.venue.trim(),
    startsAt: startsAt(draft),
    priceFrom: draft.price,
    quantity: draft.quantity,
    ...looks[draft.type],
    poster: draft.poster,
    genre: draft.type === 'other' ? undefined : t.create.types[draft.type],
    ticketType: t.create.ticketTypeName,
    noAccountLimit: !draft.limit || undefined,
    noRefund: !draft.refund || undefined,
  })
  if (!added) {
    saveDraft(draft)
    return null
  }
  claimPoster()
  clearDraft()
  return id
}
