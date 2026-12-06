import { commissionOf } from '../commission.ts'
import type { Repo, Store } from '../db/store.ts'
import { ApiError, badRequest, conflict, notFound } from '../errors.ts'
import type { EventRecord, PaymentMethod, Ticket, TicketType, User } from '../types.ts'
import { newSecret, TOTP_DIGITS, TOTP_PERIOD, verifyTotp } from '../totp.ts'
import { eventView, iso, ownEvent } from './events.ts'

export const MAX_PER_ORDER = 4

async function atLimit(repo: Repo, type: TicketType, userId: number, extra = 1) {
  return type.perPersonLimit !== null && (await repo.countHeld(userId, type.eventId)) + extra > type.perPersonLimit
}

/**
 * Что пользователь может купить сейчас: свободные места и возвращаемые билеты.
 * За каждым ждущим впереди держится по одному возвращаемому билету, остальные доступны.
 * Для не стоящих в очереди «впереди» все ждущие. Кто уже упёрся в лимит, очередь не держит.
 */
export async function availability(repo: Repo, type: TicketType, userId: number) {
  const free = Math.max(0, type.quantity - (await repo.countIssued(type.id)))
  const listed = await repo.listForResale(type.id, userId)
  let ahead = 0
  for (const waiting of await repo.listWaitlist(type.id)) {
    if (waiting === userId) break
    if (await atLimit(repo, type, waiting)) continue
    // Свой выставленный билет купить нельзя: без чужих ждущий никого не задерживает.
    if ((await repo.listForResale(type.id, waiting)).length) ahead++
  }
  return { free, resale: listed.slice(0, Math.max(0, listed.length - ahead)) }
}

async function openEvent(repo: Repo, eventId: number, now: number): Promise<EventRecord> {
  const event = await repo.getEvent(eventId)
  if (!event || event.status !== 'published') throw notFound()
  if (event.startsAt <= now) throw conflict('event_started', 'Событие уже началось')
  return event
}

async function typeOfEvent(repo: Repo, eventId: number, ticketTypeId: number) {
  const type = (await repo.listTicketTypes(eventId)).find((t) => t.id === ticketTypeId)
  if (!type) throw notFound()
  return type
}

async function ticketView(repo: Repo, ticket: Ticket, now: number) {
  const event = (await repo.getEvent(ticket.eventId))!
  // Не купили до начала — билет остаётся у владельца.
  const status = ticket.status === 'listed_for_return' && event.startsAt <= now ? 'active' : ticket.status
  return {
    id: ticket.id,
    orderId: ticket.orderId,
    status,
    price: ticket.price,
    type: { id: ticket.ticketTypeId, name: ticket.typeName },
    refundable: status === 'active' && ticket.refundAtFaceValue && event.startsAt > now,
    refund: await repo.getRefund(ticket.id).then((r) => (r ? { ...r, createdAt: iso(r.createdAt) } : null)),
    event: eventView(event),
  }
}

async function ownTicket(repo: Repo, ticketId: number, user: User) {
  const ticket = await repo.getTicket(ticketId)
  if (!ticket || ticket.ownerId !== user.id) throw notFound()
  return ticket
}

export function buyTickets(
  store: Store,
  user: User,
  eventId: number,
  order: { ticketTypeId: number; quantity: number; paymentMethod: PaymentMethod; idempotencyKey: string | null },
  commissionBps: number,
  now: number,
) {
  return store.tx(async (repo) => {
    const { quantity, paymentMethod, idempotencyKey } = order
    // Повтор запроса с тем же ключом возвращает прежний заказ, даже если билеты уже кончились.
    const previous = idempotencyKey ? await repo.findOrderByKey(user.id, idempotencyKey) : undefined
    if (previous) {
      const same = previous.eventId === eventId && previous.ticketTypeId === order.ticketTypeId &&
        previous.quantity === quantity && previous.paymentMethod === paymentMethod
      if (!same) throw conflict('idempotency_conflict', 'Ключ уже использован для другой покупки')
      const tickets = []
      for (const ticket of await repo.listTicketsByOrder(previous.id)) tickets.push(await ticketView(repo, ticket, now))
      return { id: previous.id, total: previous.total, paymentMethod, status: 'paid', tickets }
    }

    await openEvent(repo, eventId, now)
    const type = await typeOfEvent(repo, eventId, order.ticketTypeId)

    if (await atLimit(repo, type, user.id, quantity)) {
      throw conflict('account_limit', `Не больше ${type.perPersonLimit} билетов на один аккаунт`)
    }
    const { free, resale } = await availability(repo, type, user.id)
    if (free + resale.length < quantity) throw conflict('not_enough_tickets', 'Столько билетов нет')

    // Оплата — мок: считается успешной для любого способа.
    const total = type.price * quantity
    // Комиссия берётся один раз с места: за перепроданный билет она уже учтена в первом заказе.
    const commission = commissionOf(type.price * Math.min(quantity, free), commissionBps)
    const orderId = await repo.createOrder({
      userId: user.id, eventId, total, commission, commissionBps, method: paymentMethod, now, idempotencyKey,
    })
    await repo.addOrderLine(orderId, type.id, quantity, type.price)

    // Сначала свободные места, затем возвращаемые билеты.
    for (const returned of resale.slice(0, Math.max(0, quantity - free))) await repo.refundTicket(returned, now)
    const tickets = []
    for (let i = 0; i < quantity; i++) {
      // Новый секрет: код прежнего владельца перестаёт действовать.
      const ticketId = await repo.createTicket(orderId, type.id, user.id, type.price, newSecret())
      tickets.push(await ticketView(repo, (await repo.getTicket(ticketId))!, now))
    }
    await repo.leaveWaitlist(type.id, user.id)
    return { id: orderId, total, paymentMethod, status: 'paid', tickets }
  })
}

export function listTickets(store: Store, user: User, now: number) {
  return store.tx(async (repo) => {
    const result = []
    for (const ticket of await repo.listTicketsByOwner(user.id)) result.push(await ticketView(repo, ticket, now))
    return result.sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt) || a.id - b.id)
  })
}

export function getTicket(store: Store, user: User, ticketId: number, now: number) {
  return store.tx(async (repo) => ticketView(repo, await ownTicket(repo, ticketId, user), now))
}

export function returnTicket(store: Store, user: User, ticketId: number, now: number) {
  return store.tx(async (repo) => {
    const ticket = await ownTicket(repo, ticketId, user)
    await openEvent(repo, ticket.eventId, now)
    if (!ticket.refundAtFaceValue) throw conflict('refund_disabled', 'Организатор отключил возврат')
    if (ticket.status !== 'active') throw conflict('ticket_not_active', 'Этот билет нельзя вернуть')
    await repo.markListed(ticket.id, now)
    return ticketView(repo, (await repo.getTicket(ticket.id))!, now)
  })
}

export function ticketSecret(store: Store, user: User, ticketId: number) {
  return store.tx(async (repo) => {
    const ticket = await ownTicket(repo, ticketId, user)
    if (ticket.status !== 'active' && ticket.status !== 'listed_for_return') {
      throw conflict('ticket_not_active', 'Билет недействителен')
    }
    return { ticketId: ticket.id, secret: ticket.secret, period: TOTP_PERIOD, digits: TOTP_DIGITS, algorithm: 'SHA1' }
  })
}

export function checkIn(store: Store, user: User, eventId: number, ticketId: number, code: string, now: number) {
  return store.tx(async (repo) => {
    await ownEvent(repo, eventId, user)
    const ticket = await repo.getTicket(ticketId)
    if (!ticket || ticket.eventId !== eventId) throw notFound()
    if (!verifyTotp(ticket.secret, code, now)) throw new ApiError(422, 'wrong_code', 'Код не подходит')
    if (ticket.status === 'used') throw conflict('already_used', 'По этому билету уже прошли')
    if (ticket.status !== 'active' && ticket.status !== 'listed_for_return') {
      throw conflict('ticket_not_active', 'Билет недействителен')
    }
    await repo.markUsed(ticket.id, now)
    return { ticketId: ticket.id, type: ticket.typeName, status: 'used' }
  })
}

export function joinWaitlist(store: Store, user: User, eventId: number, ticketTypeId: number, now: number) {
  return store.tx(async (repo) => {
    await openEvent(repo, eventId, now)
    const type = await typeOfEvent(repo, eventId, ticketTypeId)
    if (await atLimit(repo, type, user.id)) {
      throw conflict('account_limit', `Не больше ${type.perPersonLimit} билетов на один аккаунт`)
    }
    if (!(await repo.listWaitlist(type.id)).includes(user.id)) {
      const { free, resale } = await availability(repo, type, user.id)
      if (free + resale.length > 0) throw badRequest('Билеты ещё в продаже')
    }
    await repo.joinWaitlist(eventId, type.id, user.id, now)
    return { ticketTypeId: type.id, position: (await repo.listWaitlist(type.id)).indexOf(user.id) + 1 }
  })
}

export function leaveWaitlist(store: Store, user: User, eventId: number, ticketTypeId: number) {
  return store.tx(async (repo) => {
    const event = await repo.getEvent(eventId)
    if (!event || (event.status === 'draft' && event.organizerUserId !== user.id)) throw notFound()
    await typeOfEvent(repo, eventId, ticketTypeId)
    await repo.leaveWaitlist(ticketTypeId, user.id)
  })
}
