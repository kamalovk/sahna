// Покупки. Сейчас мок: деньги не списываются, заказы лежат в хранилище устройства.
import { storage } from '../platform/storage'
import { getEvent, type EventSummary } from './events'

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
  event: Pick<EventSummary, 'id' | 'title' | 'startsAt' | 'venueName' | 'art'>
}

const KEY = 'sahna.orders'
const MOCK_DELAY_MS = 400

// Запасная копия на случай, когда хранилище недоступно.
let unsaved: Order[] | null = null

export async function getOrders(): Promise<Order[]> {
  if (unsaved) return unsaved
  try {
    const value: unknown = JSON.parse(storage.get(KEY) ?? '[]')
    return Array.isArray(value) ? (value as Order[]) : []
  } catch {
    return []
  }
}

/** Сколько ещё билетов на событие можно купить с этого аккаунта. */
export async function getRemainingTickets(eventId: string): Promise<number> {
  const bought = (await getOrders())
    .filter((order) => order.event.id === eventId)
    .reduce((sum, order) => sum + order.quantity, 0)
  return Math.max(0, MAX_TICKETS - bought)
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
    event: { id, title, startsAt, venueName, art },
  }
  const orders = [...(await getOrders()), order]
  unsaved = storage.set(KEY, JSON.stringify(orders)) ? null : orders
  return order
}
