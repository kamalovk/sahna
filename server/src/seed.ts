// Демо-события из макетов. Повторный запуск ничего не дублирует.
import type { Store } from './db/store.ts'
import { openDefaultStore } from './db/open.ts'
import type { EventFields, TicketTypeFields } from './types.ts'

// Организатор демо-событий: вход по этому номеру открывает их управление и проверку билетов.
export const DEMO_ORGANIZER_PHONE = '+77000000000'

const at = (text: string) => Date.parse(`${text}:00+05:00`)

const ticket = (name: string, price: number, quantity: number): TicketTypeFields => ({
  name, price, quantity, perPersonLimit: 4, refundAtFaceValue: true,
})

// В макетах нет: времени начала двух последних событий, их типов билетов и тиражей — это демо-значения.
export const DEMO_EVENTS: { event: EventFields; ticketType: TicketTypeFields }[] = [
  {
    event: {
      title: 'Тихий Океан', type: 'concert', category: 'music', genre: 'Электроника · Live', poster: 'lime',
      startsAt: at('2026-12-19T21:00'), doorsAt: at('2026-12-19T20:00'),
      venueName: 'Клуб «Полюс»', address: '[АДРЕС]', ageLimit: 18,
      description: 'Живой электронный сет и свет. Один вечер, один зал. Текст описания события от организатора.',
    },
    ticketType: ticket('Танцпол', 6000, 200),
  },
  {
    event: {
      title: 'Открытый микрофон', type: 'standup', category: 'standup', genre: null, poster: 'lilac',
      startsAt: at('2026-12-11T20:00'), doorsAt: null,
      venueName: 'Бар «Двор»', address: null, ageLimit: null, description: '',
    },
    ticketType: ticket('Входной', 2500, 50),
  },
  {
    event: {
      title: 'Джаз в подвале', type: 'concert', category: 'music', genre: null, poster: 'peach',
      startsAt: at('2026-12-13T20:00'), doorsAt: null,
      venueName: '«Подвал 12»', address: null, ageLimit: null, description: '',
    },
    ticketType: ticket('Входной', 4000, 50),
  },
]

export function seed(store: Store) {
  return store.tx(async (repo) => {
    const organizer = await repo.findOrCreateUser(DEMO_ORGANIZER_PHONE)
    if ((await repo.listByOrganizer(organizer.id)).length) return false
    await repo.ensureOrganizer(organizer.id, 'Демо-организатор')
    for (const { event, ticketType } of DEMO_EVENTS) {
      const eventId = await repo.createEvent(organizer.id, event, 'published')
      await repo.replaceTicketTypes(eventId, [ticketType])
    }
    return true
  })
}

if (import.meta.main) {
  const store = openDefaultStore()
  console.log((await seed(store)) ? 'Демо-события добавлены' : 'Демо-события уже есть')
  store.close()
}
