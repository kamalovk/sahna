// Очередь на возвращаемые билеты. Каждый выставленный билет предлагается ждущим по порядку,
// каждому на 30 минут. Фоновых таймеров нет: пропущенные окна досчитываются при следующем обращении,
// следующее окно начинается ровно там, где кончилось предыдущее. После начала события окон нет.
//
// Состояние предложений (кто получал, открыт ли всем) — это место на перепродажу. Деньги получает
// не тот, чей билет предлагали, а тот, кто выставил раньше (см. swapSlots при покупке).
import type { Repo, Store } from '../db/store.ts'
import type { TicketType } from '../types.ts'

export const OFFER_MS = 30 * 60_000

export async function atLimit(repo: Repo, type: TicketType, userId: number, extra = 1) {
  return type.perPersonLimit !== null && (await repo.countHeld(userId, type.eventId)) + extra > type.perPersonLimit
}

interface Slot {
  ticketId: number
  received: Set<number>
  current: { userId: number; expiresAt: number } | null
  /** Сколько ждущих ещё не получали это место. */
  remaining: number
  /** Все до этой позиции очереди место уже получали. */
  cursor: number
  open: boolean
}

/**
 * Приводит предложения в соответствие с текущим временем. Вызывать до и после любого изменения
 * очереди, выставленных билетов или числа билетов у пользователя. Досчёт идёт в памяти,
 * в базу пишется только итог.
 */
export async function settleOffers(repo: Repo, type: TicketType, now: number) {
  const { startsAt } = (await repo.getEvent(type.eventId))!
  if (now >= startsAt) return
  const listed = await repo.listForResale(type.id)
  const released = new Set(await repo.listReleased(type.id))
  const waitingFor = listed.filter((t) => !released.has(t.id))
  if (!waitingFor.length) return

  const eligible: number[] = []
  for (const userId of await repo.listWaitlist(type.id)) {
    // Свой билет купить нельзя: нужен хотя бы один чужой.
    if (listed.some((t) => t.ownerId !== userId) && !(await atLimit(repo, type, userId))) eligible.push(userId)
  }
  const isEligible = new Set(eligible)
  const slots = new Map<number, Slot>(waitingFor.map((t) =>
    [t.id, { ticketId: t.id, received: new Set(), current: null, remaining: 0, cursor: 0, open: false }]))
  for (const row of await repo.listOffers(type.id)) {
    const slot = slots.get(row.ticketId)!
    slot.received.add(row.userId)
    if (!row.ended) slot.current = { userId: row.userId, expiresAt: row.expiresAt }
  }
  for (const slot of slots.values()) {
    slot.remaining = eligible.length - [...slot.received].filter((userId) => isEligible.has(userId)).length
  }

  const added: { ticketId: number; userId: number; expiresAt: number; ended: boolean }[] = []
  const ended: { ticketId: number; userId: number; expiresAt: number }[] = []
  const fresh = new Map<Slot, (typeof added)[number]>()

  /** Раздаёт свободные места по состоянию на момент at. */
  function step(at: number) {
    const busy = new Set<number>()
    const idle: Slot[] = []
    let held = 0
    for (const slot of slots.values()) {
      if (slot.open) continue
      const offer = slot.current
      // Истекло, вышел из очереди или добрал лимит: это пропуск, место идёт дальше.
      if (offer && (offer.expiresAt <= at || !isEligible.has(offer.userId))) {
        const expiresAt = Math.min(offer.expiresAt, at)
        const row = fresh.get(slot)
        if (row) Object.assign(row, { expiresAt, ended: true })
        else ended.push({ ticketId: slot.ticketId, userId: offer.userId, expiresAt })
        fresh.delete(slot)
        slot.current = null
      }
      if (slot.current) {
        busy.add(slot.current.userId)
        held++
      } else idle.push(slot)
    }

    const pending: Slot[] = []
    for (const slot of idle) {
      if (slot.remaining === 0) {
        slot.open = true
        continue
      }
      while (slot.cursor < eligible.length && slot.received.has(eligible[slot.cursor]!)) slot.cursor++
      let next: number | undefined
      for (let i = slot.cursor; i < eligible.length && next === undefined; i++) {
        const userId = eligible[i]!
        if (!busy.has(userId) && !slot.received.has(userId)) next = userId
      }
      if (next === undefined) {
        pending.push(slot)
        continue
      }
      // Одному ждущему — не больше одного места за раз.
      slot.current = { userId: next, expiresAt: Math.min(at + OFFER_MS, startsAt) }
      slot.received.add(next)
      slot.remaining--
      busy.add(next)
      held++
      const row = { ticketId: slot.ticketId, ...slot.current, ended: false }
      added.push(row)
      fresh.set(slot, row)
    }
    // Не получавшие это место заняты другими: ждём их. Лишнее сверх числа ждущих открывается всем.
    for (const slot of pending) {
      if (held < eligible.length) held++
      else slot.open = true
    }
  }

  for (;;) {
    let next = Infinity
    for (const slot of slots.values()) if (slot.current) next = Math.min(next, slot.current.expiresAt)
    if (next > now) break
    step(next)
  }
  step(now)

  for (const row of ended) await repo.endOffer(row.ticketId, row.userId, row.expiresAt)
  for (const row of added) await repo.addOffer(row.ticketId, row.userId, row.expiresAt, row.ended)
  // Открытое всем место обратно в бронь не уходит.
  for (const slot of slots.values()) if (slot.open) await repo.releaseResale(slot.ticketId)
}

export async function settleEvent(repo: Repo, eventId: number, now: number) {
  for (const type of await repo.listTicketTypes(eventId)) await settleOffers(repo, type, now)
}

/** Отдельная транзакция: досчитанное не пропадёт, даже если сам запрос будет отклонён. */
export function commitOffers(store: Store, eventId: number, now: number) {
  return store.tx((repo) => settleEvent(repo, eventId, now))
}

/** Места на перепродажу, доступные пользователю: предложенное лично ему первым, затем открытые всем. */
export async function resaleSlots(repo: Repo, type: TicketType, userId: number, now: number) {
  const mine = (await repo.listOffers(type.id)).find((o) => !o.ended && o.userId === userId && o.expiresAt > now)
  const released = await repo.listReleased(type.id)
  return {
    slots: mine ? [mine.ticketId, ...released] : released,
    offerExpiresAt: mine?.expiresAt ?? null,
  }
}

/** Что пользователь может купить сейчас: свободные места и число возвращаемых билетов. */
export async function availability(repo: Repo, type: TicketType, userId: number, now: number) {
  if (now >= (await repo.getEvent(type.eventId))!.startsAt) return { free: 0, resale: 0, offerExpiresAt: null }
  await settleOffers(repo, type, now)
  const free = Math.max(0, type.quantity - (await repo.countIssued(type.id)))
  const { slots, offerExpiresAt } = await resaleSlots(repo, type, userId, now)
  const others = (await repo.listForResale(type.id)).filter((t) => t.ownerId !== userId)
  return { free, resale: Math.min(slots.length, others.length), offerExpiresAt }
}
