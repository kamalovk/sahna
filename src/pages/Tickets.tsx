import { useEffect, useState, type KeyboardEvent } from 'react'
import { getTickets } from '../api/tickets'
import { Button, ButtonLink } from '../components/Button'
import { cx } from '../components/cx'
import { Poster } from '../components/Poster'
import { TabBar } from '../components/TabBar'
import { t } from '../i18n'
import { formatEventDate } from '../lib/format'
import { groupTickets, type TicketGroup } from '../lib/groupTickets'
import { useLoad } from '../lib/useLoad'
import { useStarted } from '../lib/useStarted'
import styles from './Tickets.module.css'

const s = t.tickets
const tabs = ['upcoming', 'past'] as const
type Tab = (typeof tabs)[number]

const loadTickets = () => getTickets()

function TicketCard({ group, past }: { group: TicketGroup; past: boolean }) {
  const { event, tickets } = group
  const [started] = useStarted(event.startsAt)
  const start = formatEventDate(event.startsAt)
  const typeName = tickets[0].typeName
  const first = `/tickets/${tickets[0].id}`
  const listed = started
    ? 0
    : tickets.filter((ticket) => ticket.status === 'listed_for_return').length
  // Вернуть из списка предлагаем первый ещё не выставленный; конкретный выбирают на билете.
  const returnable = event.noRefund
    ? undefined
    : tickets.find((ticket) => ticket.status === 'active' && ticket.price !== undefined)

  return (
    <li className={styles.card}>
      <div className={styles.head}>
        <Poster art={event.art} size="thumb-sm" />
        <div className={styles.info}>
          <h2 className={styles.name}>{event.title}</h2>
          <span className={styles.meta}>
            {start.date} · {start.time} · {event.venueName}
          </span>
        </div>
      </div>
      <div className={styles.footer}>
        <span className={styles.count}>
          {s.count(tickets.length)}
          {typeName && ` · ${typeName}`}
        </span>
        {listed > 0 && <span className={styles.listed}>{s.listed(listed)}</span>}
        {!past && (
          <div className={styles.actions}>
            {!started && returnable && (
              <ButtonLink
                to={`/tickets/${returnable.id}/return`}
                variant="secondary"
                size="sm"
                aria-label={s.forEvent(s.giveBack, event.title)}
              >
                {s.giveBack}
              </ButtonLink>
            )}
            <ButtonLink to={first} size="sm" aria-label={s.forEvent(s.open, event.title)}>
              {s.open}
            </ButtonLink>
          </div>
        )}
      </div>
    </li>
  )
}

export function Tickets() {
  const { load, retry } = useLoad(loadTickets)
  const [tab, setTab] = useState<Tab>('upcoming')

  // Переход из прокрученного экрана не должен открывать список с середины.
  useEffect(() => {
    document.documentElement.scrollTop = 0
  }, [])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const next = tab === 'upcoming' ? 'past' : 'upcoming'
    setTab(next)
    event.currentTarget.querySelector<HTMLButtonElement>(`#tab-${next}`)?.focus()
  }

  const groups = load.status === 'ready' ? groupTickets(load.data)[tab] : []

  return (
    <>
      <main className={styles.page}>
        <h1 className={styles.title}>{t.screens.tickets}</h1>

        <div role="tablist" aria-label={s.tabsLabel} className={styles.tabs} onKeyDown={onKeyDown}>
          {tabs.map((value) => (
            <button
              key={value}
              id={`tab-${value}`}
              type="button"
              role="tab"
              aria-selected={tab === value}
              aria-controls="tickets-panel"
              tabIndex={tab === value ? 0 : -1}
              className={cx(styles.tab, tab === value && styles.selected)}
              onClick={() => setTab(value)}
            >
              {s[value]}
            </button>
          ))}
        </div>

        <div role="tabpanel" id="tickets-panel" aria-labelledby={`tab-${tab}`} tabIndex={0}>
          <div role="status">
            {load.status === 'loading' && <p className={styles.message}>{t.afisha.loading}</p>}
          </div>
          {load.status === 'error' && (
            <div role="alert" className={styles.message}>
              <p className={styles.note}>{s.loadError}</p>
              <Button variant="secondary" size="sm" onClick={retry}>
                {t.afisha.retry}
              </Button>
            </div>
          )}
          {load.status === 'ready' &&
            (groups.length > 0 ? (
              <ul className={styles.list}>
                {groups.map((group) => (
                  <TicketCard key={group.event.id} group={group} past={tab === 'past'} />
                ))}
              </ul>
            ) : (
              <div className={styles.message}>
                <p className={styles.note}>{tab === 'past' ? s.emptyPast : s.emptyUpcoming}</p>
                {tab === 'upcoming' && (
                  <ButtonLink to="/" size="sm">
                    {t.eventPage.toAfisha}
                  </ButtonLink>
                )}
              </div>
            ))}
        </div>
      </main>
      <TabBar />
    </>
  )
}
