export type Category = 'music' | 'clubs' | 'standup' | 'theatre'

export type EventSummary = {
  id: string
  title: string
  categories: Category[]
  /** ISO 8601 со смещением. */
  startsAt: string
  venueName: string
  /** Минимальная цена билета, тенге. */
  priceFrom: number
  /** Условный постер; с бэкендом заменится на картинку. */
  art: 'rings' | 'triangle' | 'circles'
  /** Картинка организатора (data URL); без неё показывается art. */
  poster?: string
}

export type EventDetails = EventSummary & {
  city: string
  address: string
  genre?: string
  ageLimit?: number
  doorsAt?: string
  description?: string
  ticketType?: string
  /** Сколько билетов выпущено; нет — не ограничено (демо-события). */
  quantity?: number
  /** Организатор отключил «До 4 билетов в одни руки». */
  noAccountLimit?: boolean
  /** Организатор отключил «Возврат по номиналу». */
  noRefund?: boolean
}
