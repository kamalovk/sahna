import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { getSessionPhone, signOut } from '../api/auth'
import { currentCity } from '../api/events'
import { Button, ButtonLink } from '../components/Button'
import { NextIcon, PlusIcon, UserIcon } from '../components/icons'
import { Segmented } from '../components/Segmented'
import { TabBar } from '../components/TabBar'
import { t } from '../i18n'
import { formatPhone } from '../lib/phone'
import { promptInstall, useInstallWay } from '../platform/install'
import { useTheme, type ThemePreference } from '../theme/theme'
import styles from './Profile.module.css'

const themes: ThemePreference[] = ['system', 'light', 'dark']

export function Profile() {
  const navigate = useNavigate()
  const [theme, setTheme] = useTheme()
  const [phone] = useState(getSessionPhone)
  const s = t.profile
  const install = useInstallWay()

  return (
    <>
      <main className={styles.page}>
        <header className={styles.user}>
          <span className={styles.avatar}>
            <UserIcon size={28} />
          </span>
          <div className={styles.who}>
            <h1 className={styles.name}>{phone ? `+7 ${formatPhone(phone)}` : s.guest}</h1>
            <span className={styles.muted}>{currentCity}</span>
          </div>
          {!phone && (
            <ButtonLink to="/login" size="sm">
              {s.signIn}
            </ButtonLink>
          )}
        </header>

        <Link to="/create" className={styles.create}>
          <span className={styles.plus}>
            <PlusIcon size={20} />
          </span>
          <span className={styles.who}>
            <span className={styles.createTitle}>{s.create}</span>
            <span className={styles.createText}>{s.createText}</span>
          </span>
          <span className={styles.muted}>
            <NextIcon size={18} />
          </span>
        </Link>

        <div className={styles.rows}>
          <div className={styles.row}>
            <span>{s.language}</span>
            {/* Казахских строк пока нет. */}
            <Segmented
              label={s.language}
              value="ru"
              options={[
                { value: 'ru', label: t.languages.ru },
                { value: 'kk', label: t.languages.kk, disabled: true },
              ]}
              onChange={() => {}}
            />
          </div>
          <div className={styles.row}>
            <span>{s.theme}</span>
            <Segmented
              label={s.theme}
              value={theme}
              options={themes.map((value) => ({ value, label: s.themes[value] }))}
              onChange={setTheme}
            />
          </div>
          {/* [placeholder] разделы не нарисованы. */}
          {[s.payments, s.help].map((title) => (
            <button key={title} type="button" className={styles.row} disabled>
              <span>{title}</span>
              <NextIcon size={18} />
            </button>
          ))}
          {install === 'prompt' && (
            <div className={styles.row}>
              <span>{t.install.title}</span>
              <Button variant="secondary" size="sm" onClick={promptInstall}>
                {t.install.action}
              </Button>
            </div>
          )}
          {install === 'ios' && (
            <div className={styles.row}>
              <span>{t.install.title}</span>
              <span className={styles.hint}>{t.install.ios}</span>
            </div>
          )}
          {phone && (
            <button
              type="button"
              className={styles.row}
              onClick={() => {
                signOut()
                // Из истории «назад» должен вести в профиль уже без номера.
                navigate('/profile', { replace: true })
                navigate('/login')
              }}
            >
              <span className={styles.signOut}>{s.signOut}</span>
            </button>
          )}
        </div>
      </main>
      <TabBar />
    </>
  )
}
