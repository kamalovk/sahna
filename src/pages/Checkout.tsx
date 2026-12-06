import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { getEvent, type EventDetails } from '../api/events'
import {
  createOrder,
  getPendingOrder,
  getRemainingTickets,
  MAX_TICKETS,
  paymentMethods,
  type Order,
  type OrderInput,
  type PaymentMethod,
} from '../api/orders'
import { BackButton } from '../components/BackButton'
import { Button, ButtonLink } from '../components/Button'
import { DemoNotice } from '../components/DemoNotice'
import { Poster } from '../components/Poster'
import { Stepper } from '../components/Stepper'
import { t } from '../i18n'
import { isPast } from '../lib/filterEvents'
import { formatEventDate, formatMoney } from '../lib/format'
import { useLoad } from '../lib/useLoad'
import styles from './Checkout.module.css'

const s = t.checkout

function CheckoutForm({
  event,
  remaining,
  initial,
  paying,
  onPay,
  failed,
}: {
  event: EventDetails
  remaining: number
  /** Выбор уже идущей оплаты, если на экран вернулись во время неё. */
  initial?: OrderInput
  paying: boolean
  failed: boolean
  onPay: (quantity: number, method: PaymentMethod) => void
}) {
  const [quantity, setQuantity] = useState(initial?.quantity ?? Math.min(2, remaining))
  const [method, setMethod] = useState<PaymentMethod>(initial?.paymentMethod ?? 'kaspi')
  const start = formatEventDate(event.startsAt)
  const total = formatMoney(event.priceFrom * quantity)

  return (
    <>
      <div className={styles.content}>
        <div className={styles.event}>
          <Poster art={event.art} src={event.poster} />
          <div className={styles.stack}>
            <h2 className={styles.eventTitle}>{event.title}</h2>
            <span className={styles.meta}>
              {start.date} · {start.time} · {event.venueName}
            </span>
          </div>
        </div>

        {/* Во время оплаты выбор менять нельзя. */}
        <fieldset className={styles.controls} disabled={paying}>
          <div className={styles.quantity}>
            <div className={styles.stack}>
              <span className={styles.strong}>{s.tickets}</span>
              <span className={styles.hint}>
                {event.noAccountLimit ? s.perOrder(MAX_TICKETS) : s.limit(MAX_TICKETS)}
                {remaining < MAX_TICKETS && ` · ${s.left(remaining)}`}
              </span>
            </div>
            <Stepper
              label={s.tickets}
              value={quantity}
              onChange={setQuantity}
              min={1}
              max={remaining}
            />
          </div>

          <dl className={styles.summary}>
            <div className={styles.line}>
              <dt>{s.ticketLine(quantity)}</dt>
              <dd>{total}</dd>
            </div>
            <div className={styles.line}>
              <dt>{s.fee}</dt>
              <dd>{s.feeIncluded}</dd>
            </div>
            <div className={styles.total}>
              <dt>{s.total}</dt>
              <dd>{total}</dd>
            </div>
          </dl>

          <fieldset className={styles.payment}>
            <legend className={styles.legend}>{s.payment}</legend>
            {paymentMethods.map((value) => (
              <label key={value} className={styles.option}>
                <span>{s.methods[value]}</span>
                <input
                  type="radio"
                  name="payment"
                  className={styles.radio}
                  checked={method === value}
                  onChange={() => setMethod(value)}
                />
              </label>
            ))}
          </fieldset>
        </fieldset>
      </div>

      <div className={styles.bar}>
        <DemoNotice />
        {failed && (
          <p role="alert" className={styles.error}>
            {s.payError}
          </p>
        )}
        <Button block aria-disabled={paying} onClick={() => onPay(quantity, method)}>
          {paying ? s.paying : s.pay(total)}
        </Button>
      </div>
    </>
  )
}

function CheckoutScreen({ id }: { id: string }) {
  const { load, retry } = useLoad(
    useCallback(
      () => Promise.all([getEvent(id), getRemainingTickets(id), getPendingOrder(id)?.input]),
      [id],
    ),
  )
  const navigate = useNavigate()
  const [paying, setPaying] = useState(() => getPendingOrder(id) !== undefined)
  const [failed, setFailed] = useState(false)
  // ref, а не state: второе нажатие может прийти до перерисовки.
  const locked = useRef(paying)
  const mounted = useRef(true)

  const follow = useCallback(
    (order: Promise<Order>) =>
      order.then(
        () => {
          // Замена записи в истории: «назад» не должен возвращать к повторной оплате.
          if (mounted.current) navigate('/tickets', { replace: true })
        },
        () => {
          locked.current = false
          setPaying(false)
          setFailed(true)
        },
      ),
    [navigate],
  )

  useEffect(() => {
    mounted.current = true
    document.documentElement.scrollTop = 0
    return () => {
      mounted.current = false
    }
  }, [])

  // Вернулись на экран, пока оплата ещё идёт: дожидаемся её, а не начинаем новую.
  const resumed = useRef(false)
  useEffect(() => {
    const current = getPendingOrder(id)
    if (current && !resumed.current) {
      resumed.current = true
      follow(current.promise)
    }
  }, [id, follow])

  const pay = (quantity: number, paymentMethod: PaymentMethod) => {
    if (locked.current) return
    locked.current = true
    setPaying(true)
    setFailed(false)
    follow(createOrder({ eventId: id, quantity, paymentMethod }))
  }

  const [event, remaining, initial] = load.status === 'ready' ? load.data : [null, 0, undefined]
  const past = event !== null && isPast(event)
  const soldOut = event !== null && !past && remaining === 0

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <BackButton
          className={styles.back}
          fallback={`/events/${id}`}
          disabled={paying}
          size={22}
        />
        <h1 className={styles.title}>{t.screens.checkout}</h1>
      </header>

      <div role="status">
        {load.status === 'loading' && <p className={styles.message}>{t.afisha.loading}</p>}
      </div>
      {load.status === 'error' && (
        <div role="alert" className={styles.message}>
          <p>{t.eventPage.loadError}</p>
          <Button variant="secondary" size="sm" onClick={retry}>
            {t.afisha.retry}
          </Button>
        </div>
      )}
      {load.status === 'ready' && (!event || past) && (
        <div className={styles.message}>
          <h2 className={styles.eventTitle}>{past ? s.pastTitle : t.eventPage.notFoundTitle}</h2>
          <ButtonLink to="/" size="sm">
            {t.eventPage.toAfisha}
          </ButtonLink>
        </div>
      )}
      {soldOut && (
        <div className={styles.message}>
          {/* Без лимита на аккаунт ноль означает только одно: билетов не осталось. */}
          <h2 className={styles.eventTitle}>
            {event.noAccountLimit ? s.soldOutTitle : s.limitTitle}
          </h2>
          {!event.noAccountLimit && <p className={styles.meta}>{s.limitText(MAX_TICKETS)}</p>}
          <ButtonLink to="/tickets" size="sm">
            {s.toTickets}
          </ButtonLink>
        </div>
      )}
      {event && !past && !soldOut && (
        <CheckoutForm
          event={event}
          remaining={remaining}
          initial={initial}
          paying={paying}
          failed={failed}
          onPay={pay}
        />
      )}
    </main>
  )
}

export function Checkout() {
  const { id = '' } = useParams()
  return <CheckoutScreen key={id} id={id} />
}
