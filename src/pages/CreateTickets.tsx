import { useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { COMMISSION_RATE } from '../api/commission'
import {
  loadDraft,
  PRICE_STEP,
  publishDraft,
  QUANTITY_STEP,
  saveDraft,
  validateDraft,
} from '../api/drafts'
import { MAX_TICKETS } from '../api/orders'
import { BackButton } from '../components/BackButton'
import { Button } from '../components/Button'
import { Stepper } from '../components/Stepper'
import { Switch } from '../components/Switch'
import { t } from '../i18n'
import { formatMoney, formatNumber } from '../lib/format'
import styles from './Create.module.css'
import { CreateHeader, Progress } from './CreateParts'
import { useDraft } from './useDraft'
import { leaveCreation, useLeftAfterPublish } from './useLeftAfterPublish'

const s = t.create
const percent = (COMMISSION_RATE * 100).toLocaleString('ru', { maximumFractionDigits: 2 })

export function CreateTickets() {
  return useLeftAfterPublish() ? <Navigate to="/" replace /> : <TicketsForm />
}

function TicketsForm() {
  const { draft, update, saved } = useDraft()
  const navigate = useNavigate()
  const [failed, setFailed] = useState('')
  // ref, а не state: второе нажатие может прийти до перерисовки.
  const published = useRef(false)

  const keep = () => {
    if (saveDraft(loadDraft())) navigate('/')
    else setFailed(s.draftFailed)
  }

  const publish = () => {
    if (published.current) return
    const current = loadDraft()
    if (Object.keys(validateDraft(current)).length > 0) {
      // replace и direct: крестик на шаге 1 выходит из создания, а не возвращает сюда.
      navigate('/create', { replace: true, state: { check: true, direct: true } })
      return
    }
    const id = publishDraft(current)
    if (!id) return setFailed(s.publishFailed)
    published.current = true
    leaveCreation()
    // direct: «назад» с нового события ведёт на афишу, а не в пустую форму.
    navigate(`/events/${id}`, { replace: true, state: { direct: true } })
  }

  const error = failed || (!saved && s.draftFailed)

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <BackButton className={styles.back} fallback="/create" size={22} />
        <CreateHeader title={t.screens.createTickets} step={2} />
      </header>

      <div className={styles.content}>
        <Progress step={2} />

        <section className={styles.card}>
          <div className={styles.stack}>
            <span className={styles.label}>{s.ticketType}</span>
            <h2 className={styles.typeName}>{s.ticketTypeName}</h2>
          </div>
          <div className={styles.amount}>
            <span className={styles.amountLabel}>{s.price}</span>
            <Stepper
              variant="amount"
              label={s.price}
              value={draft.price}
              min={PRICE_STEP}
              step={PRICE_STEP}
              format={formatMoney}
              onChange={(price) => update({ price })}
            />
          </div>
          <div className={styles.amount}>
            <span className={styles.amountLabel}>{s.quantity}</span>
            <Stepper
              variant="amount"
              label={s.quantity}
              value={draft.quantity}
              min={QUANTITY_STEP}
              step={QUANTITY_STEP}
              format={formatNumber}
              onChange={(quantity) => update({ quantity })}
            />
          </div>
        </section>

        {/* В макете кнопка не работает. */}
        <button type="button" className={styles.addType} disabled>
          {s.addType}
        </button>

        <div>
          <Switch
            title={s.refund}
            description={s.refundText}
            checked={draft.refund}
            onChange={(refund) => update({ refund })}
          />
          <Switch
            title={s.limit(MAX_TICKETS)}
            description={s.limitText}
            checked={draft.limit}
            onChange={(limit) => update({ limit })}
          />
        </div>

        <div className={styles.total}>
          <div className={styles.stack}>
            <span className={styles.hint}>{s.fullSale}</span>
            <span className={styles.commission}>{s.commission(percent)}</span>
          </div>
          <span className={styles.sum}>{formatMoney(draft.price * draft.quantity)}</span>
        </div>
      </div>

      <div className={styles.bar}>
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <div className={styles.actions}>
          <Button variant="secondary" onClick={keep}>
            {s.draft}
          </Button>
          <Button className={styles.publish} onClick={publish}>
            {s.publish}
          </Button>
        </div>
      </div>
    </main>
  )
}
