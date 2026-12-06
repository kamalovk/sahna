import { Link } from 'react-router'
import { t } from '../i18n'
import { formatMoney } from '../lib/format'
import { Poster, type PosterArt } from './Poster'
import styles from './EventCard.module.css'

type Props = {
  to: string
  title: string
  /** Готовая строка даты, например «Сб, 19 дек · 21:00». */
  date: string
  venue: string
  price: number
  art: PosterArt
  poster?: string
  /** featured — большая карточка с ценой «от X ₸», row — строка списка. */
  variant?: 'featured' | 'row'
  ornament?: boolean
}

export function EventCard({ to, title, date, venue, price, art, poster, variant = 'row', ornament }: Props) {
  if (variant === 'featured') {
    return (
      <Link to={to} className={styles.featured}>
        <Poster art={art} src={poster} size="featured" ornament={ornament} />
        <span className={styles.footer}>
          <span className={styles.info}>
            <span className={styles.date}>{date}</span>
            <span className={styles.bigTitle}>{title}</span>
            <span className={styles.venue}>{venue}</span>
          </span>
          <span className={styles.badge}>{t.event.priceFrom(formatMoney(price))}</span>
        </span>
      </Link>
    )
  }

  return (
    <Link to={to} className={styles.row}>
      <Poster art={art} src={poster} />
      <span className={styles.info}>
        <span className={styles.title}>{title}</span>
        <span className={styles.meta}>
          {date} · {venue}
        </span>
      </span>
      <span className={styles.price}>{formatMoney(price)}</span>
    </Link>
  )
}
