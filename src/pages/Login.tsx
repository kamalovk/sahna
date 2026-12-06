import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { getPendingCode, getSessionPhone, isPhone, requestCode } from '../api/auth'
import { BackButton } from '../components/BackButton'
import { Button } from '../components/Button'
import { DemoNotice } from '../components/DemoNotice'
import { Input } from '../components/Input'
import { Logo } from '../components/Logo'
import { Segmented } from '../components/Segmented'
import { t } from '../i18n'
import { formatPhone, phoneDigits } from '../lib/phone'
import styles from './Login.module.css'

export function Login() {
  const navigate = useNavigate()
  const { key, state } = useLocation()
  const [signedIn] = useState(() => getSessionPhone() !== null)
  // После «Изменить номер» поле не пустое.
  const [value, setValue] = useState(() => formatPhone(getPendingCode()?.phone ?? ''))
  const [invalid, setInvalid] = useState(false)
  const s = t.login

  if (signedIn) return <Navigate to="/profile" replace />

  const change = (event: ChangeEvent<HTMLInputElement>) => {
    const { value: raw, selectionStart } = event.target
    // При правке в середине не переформатируем, иначе курсор прыгнет в конец.
    setValue(selectionStart === raw.length ? formatPhone(phoneDigits(raw)) : raw)
    setInvalid(false)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const phone = phoneDigits(value)
    if (!isPhone(phone)) return setInvalid(true)
    requestCode(phone)
    // Код заменяет этот экран в истории: после входа «назад» не должно вести сюда.
    const direct = key === 'default' || state?.direct === true
    navigate('/login/code', { replace: true, state: { direct } })
  }

  return (
    <main className={styles.page}>
      <div className={styles.top}>
        {/* В макете крестика нет, но вход не обязателен: с экрана должен быть выход. */}
        <BackButton className={styles.close} fallback="/profile" close />
        <Segmented
          size="lg"
          label={t.profile.language}
          value="ru"
          options={[
            { value: 'ru', label: t.languages.ru },
            { value: 'kk', label: t.languages.kk, disabled: true },
          ]}
          onChange={() => {}}
        />
      </div>

      <div className={styles.brand}>
        <Logo size={112} wordmark={false} />
        <h1 className={styles.word}>{t.wordmark}</h1>
        <p className={styles.slogan}>{s.slogan}</p>
      </div>

      <form className={styles.form} onSubmit={submit} noValidate>
        <Input
          label={s.phone}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          size="lg"
          prefix="+7"
          placeholder={s.phonePlaceholder}
          value={value}
          onChange={change}
          error={invalid ? s.phoneError : undefined}
        />
        <DemoNotice />
        <Button type="submit" block>
          {s.getCode}
        </Button>
        {/* [placeholder] текстов условий и политики нет, поэтому не ссылки. */}
        <p className={styles.terms}>{s.terms}</p>
      </form>
    </main>
  )
}
