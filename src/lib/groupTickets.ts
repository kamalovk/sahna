import type { Ticket } from '../api/tickets'
import { isPast } from './filterEvents'

// У входа билет нужен и после начала, поэтому в «Прошедшие» он уходит не сразу.
const KEEP_UPCOMING_MS = 12 * 60 * 60 * 1000

export type TicketGroup = {
  event: Ticket['event']
  tickets: Ticket[]
  /** Событие началось: вернуть билет уже нельзя. */
  started: boolean
}

/** Карточка на событие: ближайшие предстоящие первыми, прошедшие — от недавних. */
export function groupTickets(tickets: Ticket[]) {
  const byEvent = new Map<string, TicketGroup>()
  for (const ticket of tickets) {
    const group = byEvent.get(ticket.event.id)
    if (group) group.tickets.push(ticket)
    else {
      const started = isPast(ticket.event)
      byEvent.set(ticket.event.id, { event: ticket.event, tickets: [ticket], started })
    }
  }
  const start = (group: TicketGroup) => Date.parse(group.event.startsAt)
  const isOver = (group: TicketGroup) => Date.now() >= start(group) + KEEP_UPCOMING_MS
  const groups = [...byEvent.values()].sort((a, b) => start(a) - start(b))
  return {
    upcoming: groups.filter((group) => !isOver(group)),
    past: groups.filter(isOver).reverse(),
  }
}
