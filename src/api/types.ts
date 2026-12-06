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
  /** Показывать большой карточкой. */
  featured?: boolean
}

export type EventDetails = EventSummary & {
  city: string
  address: string
  genre?: string
  ageLimit?: number
  doorsAt?: string
  description?: string
}
