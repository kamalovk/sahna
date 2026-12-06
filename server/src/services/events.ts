import { dateRange, type DateFilter } from '../dates.ts'
import type { Repo, Store } from '../db/store.ts'
import { badRequest, conflict, notFound } from '../errors.ts'
import {
  CATEGORIES, EVENT_TYPES,
  type Category, type EventFields, type EventRecord, type EventStatus, type EventType, type TicketTypeFields, type User,
} from '../types.ts'
import * as v from '../validate.ts'
import { availability } from './offers.ts'

export const PRICE_STEP = 500
export const QUANTITY_STEP = 50
// Технические потолки от переполнения, не продуктовые правила.
const MAX_PRICE = 10_000_000
const MAX_QUANTITY = 100_000
const ACCOUNT_LIMIT = 4

// Типы из формы создания и категории афиши в SPEC не совпадают: это соответствие по умолчанию.
const DEFAULT_CATEGORY: Record<EventType, Category | null> = {
  party: 'clubs',
  concert: 'music',
  standup: 'standup',
  other: null,
}

export const iso = (time: number) => new Date(time).toISOString()

export function eventView(event: EventRecord) {
  const { organizerUserId: _, startsAt, doorsAt, ...rest } = event
  return { ...rest, startsAt: iso(startsAt), doorsAt: doorsAt === null ? null : iso(doorsAt) }
}

function parseTicketType(value: unknown): TicketTypeFields {
  const body = v.object(value, 'ticketTypes[]')
  const price = v.integer(body.price, 'price', PRICE_STEP, MAX_PRICE)
  const quantity = v.integer(body.quantity, 'quantity', QUANTITY_STEP, MAX_QUANTITY)
  if (price % PRICE_STEP) throw badRequest(`price: шаг ${PRICE_STEP}`)
  if (quantity % QUANTITY_STEP) throw badRequest(`quantity: шаг ${QUANTITY_STEP}`)
  return {
    name: v.string(body.name, 'name', 60),
    price,
    quantity,
    perPersonLimit: v.boolean(body.limitPerAccount, 'limitPerAccount', true) ? ACCOUNT_LIMIT : null,
    refundAtFaceValue: v.boolean(body.refundAtFaceValue, 'refundAtFaceValue', true),
  }
}

function parseEvent(input: unknown) {
  const body = v.object(input)
  const type = v.oneOf(body.type, 'type', EVENT_TYPES)
  const fields: EventFields = {
    title: v.string(body.title, 'title', 120),
    type,
    category: v.optional(body.category, (x) => v.oneOf(x, 'category', CATEGORIES)) ?? DEFAULT_CATEGORY[type],
    genre: v.optional(body.genre, (x) => v.string(x, 'genre', 60)),
    poster: v.optional(body.poster, (x) => v.string(x, 'poster', 500)),
    startsAt: v.date(body.startsAt, 'startsAt'),
    doorsAt: v.optional(body.doorsAt, (x) => v.date(x, 'doorsAt')),
    venueName: v.string(body.venueName, 'venueName', 120),
    address: v.optional(body.address, (x) => v.string(x, 'address', 200)),
    ageLimit: v.optional(body.ageLimit, (x) => v.integer(x, 'ageLimit', 0, 21)),
    description: v.optional(body.description, (x) => v.string(x, 'description', 5000)) ?? '',
  }
  if (fields.doorsAt !== null && fields.doorsAt > fields.startsAt) throw badRequest('doorsAt: не позже начала')
  if (!Array.isArray(body.ticketTypes) || body.ticketTypes.length < 1 || body.ticketTypes.length > 10) {
    throw badRequest('ticketTypes: от 1 до 10 типов')
  }
  return {
    fields,
    ticketTypes: body.ticketTypes.map(parseTicketType),
    status: v.optional(body.status, (x) => v.oneOf(x, 'status', ['draft', 'published'] as const)) ?? ('draft' as EventStatus),
    organizerName: v.optional(body.organizerName, (x) => v.string(x, 'organizerName', 120)),
  }
}

function assertFuture(status: EventStatus, startsAt: number, now: number) {
  if (status === 'published' && startsAt <= now) throw badRequest('startsAt: опубликовать можно только будущее событие')
}

async function detail(repo: Repo, event: EventRecord, user: User | null, now: number) {
  const types = []
  for (const type of await repo.listTicketTypes(event.id)) {
    const { free, resale, offerExpiresAt } = await availability(repo, type, user?.id ?? 0, now)
    types.push({
      id: type.id,
      name: type.name,
      price: type.price,
      perPersonLimit: type.perPersonLimit,
      refundAtFaceValue: type.refundAtFaceValue,
      available: free + resale,
      soldOut: free + resale === 0,
      // До какого момента возвращаемый билет придержан лично для этого пользователя.
      offerExpiresAt: offerExpiresAt === null ? null : iso(offerExpiresAt),
      onWaitlist: user ? (await repo.listWaitlist(type.id)).includes(user.id) : false,
      // Тираж виден только организатору.
      ...(user?.id === event.organizerUserId ? { quantity: type.quantity } : {}),
    })
  }
  if (user?.id !== event.organizerUserId) return { ...eventView(event), ticketTypes: types }
  // Деньги видит только организатор.
  const finance = await repo.eventFinance(event.id)
  return {
    ...eventView(event),
    ticketTypes: types,
    finance: { ...finance, payout: finance.sales - finance.refunds - finance.commission },
  }
}

/** Своё событие; чужое неотличимо от несуществующего. */
export async function ownEvent(repo: Repo, eventId: number, user: User) {
  const event = await repo.getEvent(eventId)
  if (!event || event.organizerUserId !== user.id) throw notFound()
  return event
}

export function listEvents(
  store: Store,
  filter: { query: string | null; category: Category | null; date: DateFilter | null },
  now: number,
) {
  const range = filter.date ? dateRange(filter.date, now) : null
  return store.tx(async (repo) =>
    (await repo.listPublished(now, filter.query, filter.category, range))
      .map((event) => ({ ...eventView(event), minPrice: event.minPrice })),
  )
}

export function getEvent(store: Store, eventId: number, user: User | null, now: number) {
  return store.tx(async (repo) => {
    const event = await repo.getEvent(eventId)
    if (!event || (event.status === 'draft' && event.organizerUserId !== user?.id)) throw notFound()
    return detail(repo, event, user, now)
  })
}

export function listOwnEvents(store: Store, user: User, now: number) {
  return store.tx(async (repo) => {
    const result = []
    for (const event of await repo.listByOrganizer(user.id)) result.push(await detail(repo, event, user, now))
    return result
  })
}

export function createEvent(store: Store, user: User, body: unknown, now: number) {
  const input = parseEvent(body)
  assertFuture(input.status, input.fields.startsAt, now)
  return store.tx(async (repo) => {
    await repo.ensureOrganizer(user.id, input.organizerName)
    const eventId = await repo.createEvent(user.id, input.fields, input.status)
    await repo.replaceTicketTypes(eventId, input.ticketTypes)
    return detail(repo, (await repo.getEvent(eventId))!, user, now)
  })
}

export function updateDraft(store: Store, user: User, eventId: number, body: unknown, now: number) {
  return store.tx(async (repo) => {
    const event = await ownEvent(repo, eventId, user)
    if (event.status !== 'draft') throw conflict('already_published', 'Менять можно только черновик')
    const input = parseEvent(body)
    assertFuture(input.status, input.fields.startsAt, now)
    await repo.ensureOrganizer(user.id, input.organizerName)
    await repo.updateEvent(eventId, input.fields, input.status)
    await repo.replaceTicketTypes(eventId, input.ticketTypes)
    return detail(repo, (await repo.getEvent(eventId))!, user, now)
  })
}

export function publishEvent(store: Store, user: User, eventId: number, now: number) {
  return store.tx(async (repo) => {
    const event = await ownEvent(repo, eventId, user)
    assertFuture('published', event.startsAt, now)
    await repo.setEventStatus(eventId, 'published')
    return detail(repo, (await repo.getEvent(eventId))!, user, now)
  })
}
