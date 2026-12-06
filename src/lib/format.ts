import { t } from '../i18n'

const NBSP = ' '

/** 12000 -> "12 000" (неразрывные пробелы). Только целые числа. */
export function formatNumber(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP)
}

/** 12000 -> "12 000 ₸" (неразрывные пробелы). */
export function formatMoney(tenge: number): string {
  return `${formatNumber(tenge)}${NBSP}₸`
}

// Время события показываем по Казахстану, а не по часовому поясу устройства.
const eventParts = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Almaty',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function almatyParts(iso: string) {
  const parts = Object.fromEntries(
    eventParts.formatToParts(new Date(iso)).map((part) => [part.type, part.value]),
  )
  const month = Number(parts.month) - 1
  const day = Number(parts.day)
  const weekday = new Date(Date.UTC(Number(parts.year), month, day)).getUTCDay()
  return { weekday, day, month, time: `${parts.hour}:${parts.minute}` }
}

/** «Сб, 19 дек» и «21:00». */
export function formatEventDate(iso: string): { date: string; time: string } {
  const { weekday, day, month, time } = almatyParts(iso)
  return { date: `${t.date.weekdays[weekday]}, ${day} ${t.date.months[month]}`, time }
}

/** «Суббота, 19 декабря» и «21:00». */
export function formatEventDateLong(iso: string): { date: string; time: string } {
  const { weekday, day, month, time } = almatyParts(iso)
  return { date: `${t.date.weekdaysFull[weekday]}, ${day} ${t.date.monthsOf[month]}`, time }
}
