// Покупки. Сейчас мок: деньги не списываются, заказы лежат в хранилище устройства.
import { storage } from '../platform/storage'
import { getEvent, type EventDetails, type EventSummary } from './events'

export const paymentMethods = ['kaspi', 'card', 'apple'] as const
export type PaymentMethod = (typeof paymentMethods)[number]

export const MAX_TICKETS = 4

export type Order = {
  id: string
  createdAt: string
  quantity: number
  total: number
  paymentMethod: PaymentMethod
  /** Снимок события, чтобы билеты показывались без сети. */
  event: Pick<EventSummary, 'id' | 'title' | 'startsAt' | 'venueName' | 'art'> &
    Pick<EventDetails, 'ticketType' | 'noRefund'>
}

const KEY = 'sahna.orders'
const MOCK_DELAY_MS = 400

// Запасная копия на случай, когда хранилище недоступно.
let unsaved: unknown[] | null = null

/** Всё, что лежит в хранилище, как есть: чужие и битые записи не теряются при дозаписи. */
function readStored(): unknown[] {
  if (unsaved) return unsaved
  try {
    const value: unknown = JSON.parse(storage.get(KEY) ?? '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** Минимум, по которому билеты засчитываются в лимит. */
type Counted = { id: string; quantity: number; event: { id: string } }

function isCounted(value: unknown): value is Counted {
  if (!isObject(value) || !isObject(value.event)) return false
  const { id, quantity, event } = value
  return (
    typeof id === 'string' &&
    id !== '' &&
    typeof event.id === 'string' &&
    Number.isInteger(quantity) &&
    (quantity as number) >= 1 &&
    (quantity as number) <= MAX_TICKETS
  )
}

/** Запись, которую можно показать: есть всё о событии. */
function isOrder(value: unknown): value is Order {
  if (!isCounted(value)) return false
  const event: Record<string, unknown> = value.event
  return (
    typeof event.title === 'string' &&
    typeof event.venueName === 'string' &&
    typeof event.startsAt === 'string' &&
    !Number.isNaN(Date.parse(event.startsAt)) &&
    ['rings', 'triangle', 'circles'].includes(event.art as string)
  )
}

/** Повреждённые записи пропускаются. */
export async function getOrders(): Promise<Order[]> {
  const orders = readStored().filter(isOrder)
  return [...new Map(orders.map((order) => [order.id, order])).values()]
}

/** Сколько ещё билетов на событие можно купить с этого аккаунта. */
export async function getRemainingTickets(eventId: string): Promise<number> {
  const bought = readStored()
    .filter(isCounted)
    .filter((order) => order.event.id === eventId)
    .reduce((sum, order) => sum + order.quantity, 0)
  const event = await getEvent(eventId)
  const perAccount = event?.noAccountLimit ? Infinity : MAX_TICKETS - bought
  const inStock = event?.quantity === undefined ? Infinity : event.quantity - bought
  // За одну покупку — не больше MAX_TICKETS, даже без лимита на аккаунт.
  return Math.max(0, Math.min(MAX_TICKETS, perAccount, inStock))
}

export type OrderInput = { eventId: string; quantity: number; paymentMethod: PaymentMethod }
export type PendingOrder = { input: OrderInput; promise: Promise<Order> }

// Незавершённые оплаты по событиям: переживают уход с экрана.
const pending = new Map<string, PendingOrder>()

export const getPendingOrder = (eventId: string) => pending.get(eventId)

/** Пока оплата по событию не завершена, повторный вызов возвращает тот же запрос. */
export function createOrder(input: OrderInput): Promise<Order> {
  const current = pending.get(input.eventId)
  if (current) return current.promise
  const promise = placeOrder(input).finally(() => pending.delete(input.eventId))
  pending.set(input.eventId, { input, promise })
  return promise
}

async function placeOrder({ eventId, quantity, paymentMethod }: OrderInput): Promise<Order> {
  const event = await getEvent(eventId)
  if (!event || Date.parse(event.startsAt) <= Date.now()) throw new Error('Событие недоступно')
  const remaining = await getRemainingTickets(eventId)
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > remaining) {
    throw new Error('Недопустимое количество билетов')
  }

  await new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS))

  const { id, title, startsAt, venueName, art } = event
  const order: Order = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
    quantity,
    total: event.priceFrom * quantity,
    paymentMethod,
    event: {
      id,
      title,
      startsAt,
      venueName,
      art,
      ...(event.ticketType && { ticketType: event.ticketType }),
      ...(event.noRefund && { noRefund: true }),
    },
  }
  const orders = [...readStored(), order]
  unsaved = storage.set(KEY, JSON.stringify(orders)) ? null : orders
  return order
}
