import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { CODE_LENGTH, RESEND_SECONDS, confirmCode, getPendingCode, requestCode } from '../api/auth'
import { Button } from '../components/Button'
import { CodeInput } from '../components/CodeInput'
import { DemoNotice } from '../components/DemoNotice'
import { BackIcon } from '../components/icons'
import { t } from '../i18n'
import { formatPhone } from '../lib/phone'
import styles from './LoginCode.module.css'

const emptyCode = () => Array<string>(CODE_LENGTH).fill('')

function secondsLeft(sentAt: number) {
  const left = Math.ceil((sentAt + RESEND_SECONDS * 1000 - Date.now()) / 1000)
  return Math.max(0, Math.min(RESEND_SECONDS, left))
}

export function LoginCode() {
  const navigate = useNavigate()
  const { key, state } = useLocation()
  // Экран номера возвращается на место этого; direct — под ним нет экранов приложения.
  const phoneScreen = { replace: true, state: { direct: key === 'default' || state?.direct === true } }
  const [pending, setPending] = useState(getPendingCode)
  const [code, setCode] = useState(emptyCode)
  const [left, setLeft] = useState(() => (pending ? secondsLeft(pending.sentAt) : 0))
  const s = t.login

  useEffect(() => {
    if (!pending) return
    // Считаем от времени отправки: таймеры в фоне замедляются.
    const timer = setInterval(() => setLeft(secondsLeft(pending.sentAt)), 500)
    return () => clearInterval(timer)
  }, [pending])

  if (!pending) return <Navigate to="/login" {...phoneScreen} />

  const complete = code.every(Boolean)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (confirmCode(code.join(''))) navigate('/', { replace: true })
  }
  const resend = () => {
    setPending(requestCode(pending.phone))
    setLeft(RESEND_SECONDS)
    setCode(emptyCode())
  }

  return (
    <main className={styles.page}>
      <form className={styles.form} onSubmit={submit}>
        <div className={styles.body}>
          <button
            type="button"
            className={styles.back}
            aria-label={t.eventPage.back}
            onClick={() => navigate('/login', phoneScreen)}
          >
            <BackIcon size={22} />
          </button>
          <div className={styles.intro}>
            <h1 className={styles.title}>{s.codeTitle}</h1>
            <p className={styles.muted}>
              {s.sentTo}
              <br />
              <span className={styles.phone}>+7 {formatPhone(pending.phone)}</span>
            </p>
          </div>
          <CodeInput value={code} onChange={setCode} />
          <div className={styles.links}>
            {left > 0 ? (
              <span className={styles.timer}>
                {s.resendIn(`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`)}
              </span>
            ) : (
              <button type="button" className={styles.link} onClick={resend}>
                {s.resend}
              </button>
            )}
            <Link to="/login" {...phoneScreen} className={styles.link}>
              {s.changePhone}
            </Link>
          </div>
        </div>
        <div className={styles.bar}>
          <DemoNotice />
          <Button type="submit" block disabled={!complete}>
            {s.submit}
          </Button>
        </div>
      </form>
    </main>
  )
}
