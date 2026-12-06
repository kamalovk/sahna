import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { getTicket, returnTicket, type Ticket } from '../api/tickets'
import { BackButton } from '../components/BackButton'
import { Button, ButtonLink } from '../components/Button'
import { Poster } from '../components/Poster'
import { t } from '../i18n'
import { formatEventDate, formatMoney } from '../lib/format'
import { useLoad } from '../lib/useLoad'
import { useStarted } from '../lib/useStarted'
import styles from './ReturnTicket.module.css'

const s = t.returnPage

function ReturnForm({
  ticket,
  siblings,
  onRefused,
}: {
  ticket: Ticket & { price: number }
  siblings: Ticket[]
  onRefused: () => void
}) {
  const { event } = ticket
  const navigate = useNavigate()
  const [failed, setFailed] = useState(false)
  // ref, а не state: второе нажатие может прийти до перерисовки.
  const busy = useRef(false)
  const position = siblings.findIndex((item) => item.id === ticket.id) + 1

  const confirm = async () => {
    if (busy.current) return
    busy.current = true
    setFailed(false)
    try {
      await returnTicket(ticket.id)
      navigate('/tickets', { replace: true })
    } catch {
      busy.current = false
      setFailed(true)
      onRefused()
    }
  }

  return (
    <>
      <div className={styles.content}>
        <div className={styles.event}>
          <Poster art={event.art} />
          <div className={styles.stack}>
            <h2 className={styles.name}>{event.title}</h2>
            <span className={styles.meta}>
              {formatEventDate(event.startsAt).date} · {event.venueName} ·{' '}
              {siblings.length > 1 ? s.which(position, siblings.length) : t.tickets.count(1)}
            </span>
          </div>
        </div>

        <div className={styles.refund}>
          <span className={styles.meta}>{s.youGet}</span>
          <span className={styles.amount}>{formatMoney(ticket.price)}</span>
          <span className={styles.explain}>{s.explain}</span>
        </div>

        <ol className={styles.steps}>
          {s.steps.map((step, index) => (
            <li key={step} className={styles.step}>
              <span className={styles.number} aria-hidden="true">
                {index + 1}
              </span>
              <span className={styles.stepText}>{step}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className={styles.bar}>
        {failed && (
          <p role="alert" className={styles.error}>
            {s.failed}
          </p>
        )}
        <Button block onClick={confirm}>
          {t.tickets.giveBack}
        </Button>
        <ButtonLink block variant="text" to="/tickets" replace>
          {s.keep}
        </ButtonLink>
      </div>
    </>
  )
}

function ReturnScreen({ id }: { id: string }) {
  const { load, retry } = useLoad(useCallback(() => getTicket(id), [id]))

  useEffect(() => {
    document.documentElement.scrollTop = 0
  }, [])

  const found = load.status === 'ready' ? load.data : null
  const ticket = found?.ticket
  const [started, checkStarted] = useStarted(ticket?.event.startsAt)
  const blocked =
    load.status !== 'ready'
      ? null
      : !ticket
        ? t.ticket.notFound
        : started
          ? s.started
          : ticket.status === 'listed_for_return'
            ? s.alreadyListed
            : ticket.price === undefined || ticket.event.noRefund
              ? s.unavailable
              : null

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <BackButton className={styles.back} fallback="/tickets" size={22} />
        <h1 className={styles.title}>{t.screens.returnTicket}</h1>
      </header>

      <div role="status">
        {load.status === 'loading' && <p className={styles.message}>{t.afisha.loading}</p>}
      </div>
      {load.status === 'error' && (
        <div role="alert" className={styles.message}>
          <p>{t.tickets.loadError}</p>
          <Button variant="secondary" size="sm" onClick={retry}>
            {t.afisha.retry}
          </Button>
        </div>
      )}
      {blocked && (
        <div role={blocked === s.started ? 'alert' : undefined} className={styles.message}>
          <h2 className={styles.name}>{blocked}</h2>
          <ButtonLink to={ticket ? `/tickets/${ticket.id}` : '/tickets'} size="sm">
            {ticket ? s.toTicket : t.checkout.toTickets}
          </ButtonLink>
        </div>
      )}
      {!blocked && found && ticket?.price !== undefined && (
        <ReturnForm
          ticket={{ ...ticket, price: ticket.price }}
          siblings={found.siblings}
          onRefused={checkStarted}
        />
      )}
    </main>
  )
}

export function ReturnTicket() {
  const { id = '' } = useParams()
  return <ReturnScreen key={id} id={id} />
}
