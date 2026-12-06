// Билеты. В моке выводятся из заказов: один заказ на N мест — это N билетов.
import { mockTicketTypes } from './mocks'
import { getOrders, type Order } from './orders'

export type Ticket = {
  /** Стабильный: id заказа и номер места в нём. Идёт в адреса /tickets/:id. */
  id: string
  orderId: string
  event: Order['event']
  typeName?: string
}

export async function getTickets(): Promise<Ticket[]> {
  const orders = await getOrders()
  return orders.flatMap((order) =>
    Array.from({ length: order.quantity }, (_, index) => ({
      id: `${order.id}-${index + 1}`,
      orderId: order.id,
      event: order.event,
      typeName: mockTicketTypes[order.event.id],
    })),
  )
}
