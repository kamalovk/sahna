import { useState } from 'react'
import { currentCity, getEvents, type Category, type EventSummary } from '../api/events'
import { Button } from '../components/Button'
import { Chip } from '../components/Chip'
import { EventCard } from '../components/EventCard'
import { ChevronDownIcon, SearchIcon } from '../components/icons'
import { Input } from '../components/Input'
import { Logo } from '../components/Logo'
import { TabBar } from '../components/TabBar'
import { t } from '../i18n'
import { filterEvents, isPast } from '../lib/filterEvents'
import { formatEventDate } from '../lib/format'
import { useLoad } from '../lib/useLoad'
import styles from './Afisha.module.css'

const categories: Array<Category | 'all'> = ['all', 'music', 'clubs', 'standup', 'theatre']

const loadEvents = () => getEvents()

function EventList({ events }: { events: EventSummary[] }) {
  // События отсортированы по дате: большой карточкой всегда идёт ближайшее из показанных.
  const [featured, ...rest] = events
  const featuredDate = formatEventDate(featured.startsAt)

  return (
    <>
      <EventCard
        variant="featured"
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

export function Afisha() {
  const { load, retry } = useLoad(loadEvents)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category | 'all'>('all')
  const s = t.afisha

  const upcoming = load.status === 'ready' ? load.data.filter((event) => !isPast(event)) : []
  const found = filterEvents(upcoming, category, query)
  const noEvents = load.status === 'ready' && upcoming.length === 0
  const isEmpty = !noEvents && load.status === 'ready' && found.length === 0
  const reset = () => {
    setQuery('')
    setCategory('all')
  }

  return (
    <>
      <main className={styles.page}>
        <header className={styles.header}>
          <Logo />
          {/* Экрана выбора города пока нет. */}
          <button type="button" className={styles.city} aria-disabled="true">
            {currentCity}
            <ChevronDownIcon size={14} />
          </button>
        </header>

        <h1 className={styles.title}>{s.title}</h1>

        <div className={styles.filters}>
          <Input
            label={s.search}
            hideLabel
            type="search"
            enterKeyHint="search"
            size="search"
            icon={<SearchIcon size={18} />}
            placeholder={s.searchPlaceholder}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div role="group" aria-label={s.categoriesLabel} className={styles.chips}>
            {categories.map((value) => (
              <Chip key={value} selected={category === value} onClick={() => setCategory(value)}>
                {s.categories[value]}
              </Chip>
            ))}
          </div>
        </div>

        {load.status === 'error' && (
          <div className={styles.message} role="alert">
            <p className={styles.messageText}>{s.loadError}</p>
            <Button variant="secondary" size="sm" onClick={retry}>
              {s.retry}
            </Button>
          </div>
        )}

        {/* Область статуса всегда в DOM, иначе скринридер не объявит изменения. */}
        <div role="status" className={styles.status}>
          {load.status === 'loading' && <p className={styles.messageText}>{s.loading}</p>}
          {noEvents && <p className={styles.messageText}>{s.noEvents}</p>}
          {isEmpty && (
            <>
              <h2 className={styles.messageTitle}>{s.emptyTitle}</h2>
              <p className={styles.messageText}>{s.emptyText}</p>
            </>
          )}
        </div>
        {isEmpty && (
          <Button variant="secondary" size="sm" className={styles.reset} onClick={reset}>
            {s.reset}
          </Button>
        )}
        {found.length > 0 && <EventList events={found} />}
      </main>
      <TabBar />
    </>
  )
}
