import type { EventSummary } from '../api/events'
import { formatEventDate } from '../lib/format'
import { EventCard } from './EventCard'
import styles from './EventList.module.css'

/** События должны быть отсортированы по дате и не пусты: первое идёт большой карточкой. */
export function EventList({ events, ornament }: { events: EventSummary[]; ornament?: boolean }) {
  const [featured, ...rest] = events
  const featuredDate = formatEventDate(featured.startsAt)

  return (
    <>
      <EventCard
        variant="featured"
        ornament={ornament}
        to={`/events/${featured.id}`}
        title={featured.title}
        date={`${featuredDate.date} · ${featuredDate.time}`}
        venue={featured.venueName}
        price={featured.priceFrom}
        art={featured.art}
        poster={featured.poster}
      />
      {rest.length > 0 && (
        <ul className={styles.list}>
          {rest.map((event) => (
            <li key={event.id}>
              <EventCard
                to={`/events/${event.id}`}
                title={event.title}
                date={formatEventDate(event.startsAt).date}
                venue={event.venueName}
                price={event.priceFrom}
                art={event.art}
                poster={event.poster}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
