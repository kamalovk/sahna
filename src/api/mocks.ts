import type { EventDetails, EventSummary } from './types'

// Демо-данные из макета Main.dc.html.
export const mockCity = 'Алматы'

export const mockEvents: EventSummary[] = [
  {
    id: '1',
    title: 'Тихий Океан',
    categories: ['music', 'clubs'],
    startsAt: '2026-12-19T21:00:00+05:00',
    venueName: 'Клуб «Полюс»',
    priceFrom: 6000,
    art: 'rings',
  },
  {
    id: '2',
    title: 'Открытый микрофон',
    categories: ['standup'],
    // Время в макете не указано.
    startsAt: '2026-12-11T20:00:00+05:00',
    venueName: 'Бар «Двор»',
    priceFrom: 2500,
    art: 'triangle',
  },
  {
    id: '3',
    title: 'Джаз в подвале',
    categories: ['music'],
    startsAt: '2026-12-13T20:00:00+05:00',
    venueName: '«Подвал 12»',
    priceFrom: 4000,
    art: 'circles',
  },
]

// Подробности из макета Event.dc.html есть только у «Тихого Океана».
export const mockEventDetails: Record<string, Partial<EventDetails>> = {
  '1': {
    genre: 'Электроника · Live',
    ageLimit: 18,
    doorsAt: '2026-12-19T20:00:00+05:00',
    description:
      'Живой электронный сет и свет. Один вечер, один зал. Текст описания события от организатора.',
  },
}

export const mockAddress = '[АДРЕС]'

// Тип билета из макета Tickets.dc.html есть только у «Тихого Океана».
export const mockTicketTypes: Record<string, string> = { '1': 'Танцпол' }
