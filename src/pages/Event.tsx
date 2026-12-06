import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { getEvent, type EventDetails } from '../api/events'
import { Button, ButtonLink } from '../components/Button'
import { Tag } from '../components/Chip'
import { cx } from '../components/cx'
import { BackIcon, CalendarIcon, PinIcon, RefundIcon, ShareIcon } from '../components/icons'
import { Poster } from '../components/Poster'
import { t } from '../i18n'
import { formatEventDateLong, formatMoney } from '../lib/format'
import { useLoad } from '../lib/useLoad'
import { appUrl, copyText, share } from '../platform/share'
import styles from './Event.module.css'

const s = t.eventPage
const NOTICE_MS = 3000

function BackButton({ floating }: { floating?: boolean }) {
  const navigate = useNavigate()
  // key === 'default' — экран открыт по прямой ссылке, внутри приложения возвращаться некуда.
  const direct = useLocation().key === 'default'
  return (
    <button
      type="button"
      className={cx(styles.round, floating ? styles.back : styles.backPlain)}
      aria-label={s.back}
      onClick={() => (direct ? navigate('/', { replace: true }) : navigate(-1))}
    >
      <BackIcon size={20} />
    </button>
  )
}

function EventView({ event }: { event: EventDetails }) {
  const [notice, setNotice] = useState('')
  const start = formatEventDateLong(event.startsAt)

  // Пока открыто системное окно, повторные нажатия игнорируются.
  const sharing = useRef(false)

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  const onShare = async () => {
    if (sharing.current) return
    sharing.current = true
    setNotice('')
    try {
      const url = appUrl(`/events/${event.id}`)
      const result = await share({ title: event.title, url })
      if (result === 'unavailable') {
        setNotice((await copyText(url)) ? s.linkCopied : s.shareFailed)
      }
    } finally {
      sharing.current = false
    }
  }

  return (
    <>
      <main className={styles.main}>
        <div className={styles.hero}>
          <Poster art={event.art} size="hero" />
          <BackButton floating />
          <button
            type="button"
            className={cx(styles.round, styles.share)}
            aria-label={s.share}
            onClick={onShare}
          >
            <ShareIcon size={20} />
          </button>
          <div role="status" className={styles.notice}>
            {notice && <span>{notice}</span>}
          </div>
        </div>

        <div className={styles.content}>
          {(event.genre || event.ageLimit !== undefined) && (
            <div className={styles.tags}>
              {event.genre && <Tag>{event.genre}</Tag>}
              {event.ageLimit !== undefined && <Tag>{s.age(event.ageLimit)}</Tag>}
            </div>
          )}

          <h1 className={styles.title}>{event.title}</h1>

          <div className={styles.facts}>
            <div className={styles.fact}>
              <CalendarIcon />
              <div className={styles.factText}>
                <span className={styles.strong}>
                  {start.date} · {start.time}
                </span>
                {event.doorsAt && (
                  <span className={styles.muted}>
                    {s.doors(formatEventDateLong(event.doorsAt).time)}
                  </span>
                )}
              </div>
            </div>
            <div className={styles.fact}>
              <PinIcon />
              <div className={styles.factText}>
                <span className={styles.strong}>{event.venueName}</span>
                <span className={styles.muted}>
                  {event.city} · {event.address}
                </span>
              </div>
            </div>
          </div>

          {event.description && <p className={styles.description}>{event.description}</p>}

          <div className={styles.note}>
            <RefundIcon />
            <div className={styles.noteText}>
              <span className={styles.strong}>{s.returnTitle}</span>
              <span className={styles.noteBody}>{s.returnText}</span>
            </div>
          </div>
        </div>
      </main>

      <div className={styles.bar}>
        <div className={styles.factText}>
          <span className={styles.price}>{formatMoney(event.priceFrom)}</span>
          <span className={styles.fees}>{s.feesIncluded}</span>
        </div>
        <ButtonLink to={`/events/${event.id}/checkout`} className={styles.buy}>
          {s.buy}
        </ButtonLink>
      </div>
    </>
  )
}

function EventScreen({ id }: { id: string }) {
  const { load, retry } = useLoad(useCallback(() => getEvent(id), [id]))

  // Переход из прокрученного списка не должен открывать экран с середины.
  useEffect(() => {
    document.documentElement.scrollTop = 0
  }, [])

  if (load.status === 'ready' && load.data) return <EventView event={load.data} />

  return (
    <main className={styles.state}>
      <BackButton />
      <div role="status">
        {load.status === 'loading' && <p className={styles.muted}>{t.afisha.loading}</p>}
      </div>
      {load.status === 'error' && (
        <div role="alert" className={styles.message}>
          <p className={styles.muted}>{s.loadError}</p>
          <Button variant="secondary" size="sm" onClick={retry}>
            {t.afisha.retry}
          </Button>
        </div>
      )}
      {load.status === 'ready' && (
        <div className={styles.message}>
          <h1 className={styles.messageTitle}>{s.notFoundTitle}</h1>
          <p className={styles.muted}>{s.notFoundText}</p>
          <ButtonLink to="/" size="sm">
            {s.toAfisha}
          </ButtonLink>
        </div>
      )}
    </main>
  )
}

export function EventPage() {
  const { id = '' } = useParams()
  return <EventScreen key={id} id={id} />
}
