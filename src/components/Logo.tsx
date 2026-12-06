import { t } from '../i18n'
import styles from './Logo.module.css'

type Props = {
  /** Размер знака в px. */
  size?: number
  /** Показывать слово sahna рядом со знаком. */
  wordmark?: boolean
}

export function Logo({ size = 32, wordmark = true }: Props) {
  return (
    <span className={styles.logo}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        {...(wordmark ? { 'aria-hidden': true } : { role: 'img', 'aria-label': t.appName })}
      >
        <path
          className={styles.mark}
          d="M6 8H34A2 2 0 0 1 36 10V16A4 4 0 0 0 36 24V30A2 2 0 0 1 34 32H6A2 2 0 0 1 4 30V24A4 4 0 0 0 4 16V10A2 2 0 0 1 6 8Z"
        />
        <path className={styles.perforation} d="M26 13v14" strokeWidth="2" strokeDasharray="2 3" />
      </svg>
      {wordmark && <span className={styles.word}>{t.wordmark}</span>}
    </span>
  )
}
