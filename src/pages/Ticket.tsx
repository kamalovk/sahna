import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { getTicket, type Ticket } from '../api/tickets'
import { BackButton } from '../components/BackButton'
import { Button, ButtonLink } from '../components/Button'
import { BackIcon, NextIcon } from '../components/icons'
import { Poster } from '../components/Poster'
import { QrCode } from '../components/QrCode'
import { TabBar } from '../components/TabBar'
import { t } from '../i18n'
import { isPast } from '../lib/filterEvents'
import { formatEventDate } from '../lib/format'
import { totp, totpStep } from '../lib/totp'
import { useLoad } from '../lib/useLoad'
import styles from './Ticket.module.css'

const s = t.ticket

/** Код меняется каждые 15 секунд; сеть не нужна. */
function useTicketCode({ id, secret }: Ticket) {
  const [, setStep] = useState(() => totpStep(Date.now()))
  useEffect(() => {
    const timer = setInterval(() => setStep(totpStep(Date.now())), 500)
    return () => clearInterval(timer)
  }, [])
  return `sahna:${id}:${totp(secret, Date.now())}`
}

function TicketView({ ticket, siblings }: { ticket: Ticket; siblings: Ticket[] }) {
  const { event, typeName } = ticket
  const start = formatEventDate(event.startsAt)
  const code = useTicketCode(ticket)
  const navigate = useNavigate()
  const location = useLocation()
  const index = siblings.findIndex((item) => item.id === ticket.id)
  const listed = ticket.status === 'listed_for_return'

  const show = (offset: number) =>
    // Замена записи: «назад» ведёт к списку, а не перебирает билеты.
    navigate(`/tickets/${siblings[index + offset].id}`, {
      replace: true,
      state: location.key === 'default' ? { direct: true } : location.state,
    })

  return (
    <>
      <article className={styles.card}>
        <div className={styles.event}>
          <Poster art={event.art} size="thumb-sm" />
          <div className={styles.stack}>
            <h2 className={styles.name}>{event.title}</h2>
            <span className={styles.muted}>
              {start.date} · {start.time} · {event.venueName}
            </span>
          </div>
        </div>

        <div className={styles.divider} aria-hidden="true" />

        <div className={styles.qr}>
          <QrCode value={code} label={s.qrLabel} />
          <span className={styles.caption}>{s.qrNote}</span>
          {listed && (
            <p className={styles.listed}>
              <strong>{s.listed}</strong>
              <br />
              {s.listedNote}
            </p>
          )}
        </div>

        <div className={styles.facts}>
          {typeName && (
            <div className={styles.stack}>
              <span className={styles.label}>{s.type}</span>
              <span className={styles.value}>{typeName}</span>
            </div>
          )}
          <div className={styles.position}>
            {siblings.length > 1 && (
              <button
                type="button"
                className={styles.arrow}
                aria-label={s.previous}
                disabled={index === 0}
                onClick={() => show(-1)}
              >
                <BackIcon size={20} />
              </button>
            )}
            <div className={styles.stack} aria-live="polite">
              <span className={styles.label}>{s.number}</span>
              <span className={styles.value}>{s.of(index + 1, siblings.length)}</span>
            </div>
            {siblings.length > 1 && (
              <button
                type="button"
                className={styles.arrow}
                aria-label={s.next}
                disabled={index === siblings.length - 1}
                onClick={() => show(1)}
              >
                <NextIcon size={20} />
              </button>
            )}
          </div>
        </div>
      </article>

      <div className={styles.actions}>
        {/* Экрана передачи в макете нет: кнопка пока неактивна. */}
        <Button variant="outline" size="md" disabled>
          {s.transfer}
        </Button>
        {listed || isPast(event) || event.noRefund || ticket.price === undefined ? (
          <Button variant="outline" size="md" disabled>
            {t.tickets.giveBack}
          </Button>
        ) : (
          <ButtonLink variant="outline" size="md" to={`/tickets/${ticket.id}/return`}>
            {t.tickets.giveBack}
          </ButtonLink>
        )}
      </div>
    </>
  )
}

export function TicketPage() {
  const { id = '' } = useParams()
  const { load, retry } = useLoad(useCallback(() => getTicket(id), [id]))

  useEffect(() => {
    document.documentElement.scrollTop = 0
  }, [])

  return (
    <>
      <main className={styles.page}>
        <header className={styles.header}>
          <BackButton className={styles.back} fallback="/tickets" size={22} />
          <h1 className={styles.title}>{t.screens.ticket}</h1>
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
        {load.status === 'ready' &&
          (load.data ? (
            <TicketView {...load.data} />
          ) : (
            <div className={styles.message}>
              <h2 className={styles.name}>{s.notFound}</h2>
              <ButtonLink to="/tickets" size="sm">
                {t.checkout.toTickets}
              </ButtonLink>
            </div>
          ))}
      </main>
      <TabBar />
    </>
  )
}
