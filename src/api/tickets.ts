// Билеты. В моке выводятся из заказов: один заказ на N мест — это N билетов.
import { storage } from '../platform/storage'
import { isPast } from '../lib/filterEvents'
import { base32Encode, sha1 } from '../lib/totp'
import { mockTicketTypes } from './mocks'
import { getOrders, type Order } from './orders'

export type Ticket = {
  /** Стабильный: id заказа и номер места в нём. Идёт в адреса /tickets/:id. */
  id: string
  orderId: string
  event: Order['event']
  typeName?: string
  /** listed_for_return — в листе ожидания; билет действует, пока его не купили. */
  status: 'active' | 'listed_for_return'
  /** Сколько заплачено за этот билет; нет, если в заказе не сохранена сумма. */
  price?: number
  /** Секрет для кода на входе. */
  secret: string
}

const KEY = 'sahna.returns'

// Запасная копия на случай, когда хранилище недоступно.
let unsaved: string[] | null = null

function readListed(): string[] {
  if (unsaved) return unsaved
  try {
    const value: unknown = JSON.parse(storage.get(KEY) ?? '[]')
    return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

function writeListed(listed: string[]) {
  unsaved = storage.set(KEY, JSON.stringify(listed)) ? null : listed
}

// Тестовый секрет выводится из id и ничего не защищает: настоящий выдаст сервер.
const mockSecret = (id: string) =>
  base32Encode(sha1(new TextEncoder().encode(`sahna-mock-ticket:${id}`)))

export async function getTickets(): Promise<Ticket[]> {
  const orders = await getOrders()
  const listed = new Set(readListed())
  return orders.flatMap((order) => {
    const price = order.total / order.quantity
    // Не купили до начала — билет остаётся у владельца.
    const open = !isPast(order.event)
    return Array.from({ length: order.quantity }, (_, index): Ticket => {
      const id = `${order.id}-${index + 1}`
      return {
        id,
        orderId: order.id,
        event: order.event,
        typeName: order.event.ticketType ?? mockTicketTypes[order.event.id],
        status: open && !order.event.noRefund && listed.has(id) ? 'listed_for_return' : 'active',
        price: Number.isInteger(price) && price > 0 ? price : undefined,
        secret: mockSecret(id),
      }
    })
  })
}

/** Билет и все билеты того же события (для «1 из 2»). null — такого билета нет. */
export async function getTicket(id: string) {
  const tickets = await getTickets()
  const ticket = tickets.find((item) => item.id === id)
  if (!ticket) return null
  return { ticket, siblings: tickets.filter((item) => item.event.id === ticket.event.id) }
}

/** Выставляет билет на возврат по номиналу. */
export async function returnTicket(id: string): Promise<void> {
  const found = await getTicket(id)
  if (!found || isPast(found.ticket.event) || found.ticket.event.noRefund || found.ticket.price === undefined) {
    throw new Error('Этот билет нельзя вернуть')
  }
  if (found.ticket.status === 'listed_for_return') return
  writeListed([...readListed(), id])
}

/** Снимает билет с возврата: можно, пока его не купили и событие не началось. */
export async function cancelReturn(id: string): Promise<void> {
  const found = await getTicket(id)
  if (!found || isPast(found.ticket.event)) throw new Error('Этот билет нельзя снять с возврата')
  writeListed(readListed().filter((item) => item !== id))
}
