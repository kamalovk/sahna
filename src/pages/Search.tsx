import { useEffect, useState, type FormEvent } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { getEvents, type Category } from '../api/events'
import { Button } from '../components/Button'
import { Chip } from '../components/Chip'
import { cx } from '../components/cx'
import { EventList } from '../components/EventList'
import { ClockIcon, CloseIcon, SearchIcon } from '../components/icons'
import { TabBar } from '../components/TabBar'
import { t } from '../i18n'
import { filterEvents, isPast, matchesWhen, type When } from '../lib/filterEvents'
import { addRecentSearch, getRecentSearches, removeRecentSearch } from '../lib/recentSearches'
import { useLoad } from '../lib/useLoad'
import shared from './Afisha.module.css'
import styles from './Search.module.css'

const dates: When[] = ['today', 'tomorrow', 'weekend']
const categories: Category[] = ['music', 'clubs', 'standup', 'theatre']

const loadEvents = () => getEvents()

export function Search() {
  // Повторное нажатие вкладки меняет state.reset: экран начинается заново.
  const { state } = useLocation()
  return <SearchScreen key={state?.reset ?? ''} />
}

function SearchScreen() {
  const { state } = useLocation()
  const { load, retry } = useLoad(loadEvents)
  // Запрос и фильтры дублируются в адресе, чтобы «назад» из события вернул результаты.
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(() => params.get('q') ?? '')
  const [when, setWhen] = useState(() => dates.find((v) => v === params.get('when')))
  const [category, setCategory] = useState(() => categories.find((v) => v === params.get('cat')))
  const [recent, setRecent] = useState(getRecentSearches)
  const active = query.trim() !== '' || when !== undefined || category !== undefined
  // Поле в фокусе на пустом экране; при возврате к результатам клавиатура не нужна.
  const [focusOnOpen] = useState(!active)
  const s = t.search
  const a = t.afisha

  useEffect(() => {
    const next = new URLSearchParams()
    if (query) next.set('q', query)
    if (when) next.set('when', when)
    if (category) next.set('cat', category)
    if (next.toString() !== params.toString()) setParams(next, { replace: true, state })
  }, [query, when, category, params, setParams, state])

  const upcoming = load.status === 'ready' ? load.data.filter((event) => !isPast(event)) : []
  const found = filterEvents(upcoming, category ?? 'all', query).filter(
    (event) => !when || matchesWhen(event, when),
  )
  const isEmpty = active && load.status === 'ready' && found.length === 0

  const remember = () => setRecent((list) => addRecentSearch(list, query))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    remember()
    ;(document.activeElement as HTMLElement | null)?.blur()
  }
  const reset = () => {
    setQuery('')
    setWhen(undefined)
    setCategory(undefined)
  }

  const dateChips = (
    <div className={styles.section}>
      <h2 className={styles.heading}>{s.when}</h2>
      <div role="group" aria-label={s.when} className={shared.chips}>
        {dates.map((value) => (
          <Chip
            key={value}
            selected={when === value}
            onClick={() => setWhen(when === value ? undefined : value)}
          >
            {s.dates[value]}
          </Chip>
        ))}
      </div>
    </div>
  )

  return (
    <>
      <main className={cx(shared.page, styles.page)}>
        <h1 className="visually-hidden">{a.search}</h1>
        <form role="search" className={styles.field} onSubmit={submit}>
          <SearchIcon size={18} />
          <input
            type="search"
            enterKeyHint="search"
            autoFocus={focusOnOpen}
            aria-label={a.search}
            placeholder={a.searchPlaceholder}
            className={styles.input}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </form>

        {!active && recent.length > 0 && (
          <section>
            <h2 className={styles.heading}>{s.recent}</h2>
            <ul className={styles.recent}>
              {recent.map((item) => (
                <li key={item} className={styles.recentRow}>
                  <button
                    type="button"
                    className={styles.recentQuery}
                    onClick={() => {
                      setQuery(item)
                      setRecent((list) => addRecentSearch(list, item))
                    }}
                  >
                    <ClockIcon size={18} />
                    <span>{item}</span>
                  </button>
                  <button
                    type="button"
                    className={styles.remove}
                    aria-label={s.remove(item)}
                    onClick={() => setRecent((list) => removeRecentSearch(list, item))}
                  >
                    <CloseIcon size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {dateChips}

        {active ? (
          <div role="group" aria-label={a.categoriesLabel} className={shared.chips}>
            {(['all', ...categories] as const).map((value) => (
              <Chip
                key={value}
                selected={(category ?? 'all') === value}
                onClick={() => setCategory(value === 'all' ? undefined : value)}
              >
                {a.categories[value]}
              </Chip>
            ))}
          </div>
        ) : (
          <section className={styles.section}>
            <h2 className={styles.heading}>{a.categoriesLabel}</h2>
            <div className={styles.tiles}>
              {categories.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={cx(styles.tile, styles[value])}
                  onClick={() => setCategory(value)}
                >
                  {a.categories[value]}
                </button>
              ))}
            </div>
          </section>
        )}

        {active && load.status === 'error' && (
          <div className={shared.message} role="alert">
            <p className={shared.messageText}>{a.loadError}</p>
            <Button variant="secondary" size="sm" onClick={retry}>
              {a.retry}
            </Button>
          </div>
        )}
        {/* Область статуса всегда в DOM, иначе скринридер не объявит изменения. */}
        <div role="status" className={shared.status}>
          {active && load.status === 'loading' && <p className={shared.messageText}>{a.loading}</p>}
          {isEmpty && (
            <>
              <h2 className={shared.messageTitle}>{a.emptyTitle}</h2>
              <p className={shared.messageText}>{a.emptyText}</p>
            </>
          )}
        </div>
        {isEmpty && (
          <Button variant="secondary" size="sm" className={shared.reset} onClick={reset}>
            {a.reset}
          </Button>
        )}
        {active && found.length > 0 && (
          // Открытое из результатов тоже запоминает запрос.
          <div
            className={styles.results}
            onClick={(event) => (event.target as Element).closest('a') && remember()}
          >
            <EventList events={found} ornament={false} />
          </div>
        )}
      </main>
      <TabBar />
    </>
  )
}
