import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import { cx } from './cx'
import styles from './Input.module.css'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'prefix'> & {
  label: string
  /** Подпись только для скринридеров (поиск). */
  hideLabel?: boolean
  icon?: ReactNode
  /** Неизменяемый префикс, например «+7». */
  prefix?: string
  /** search 48, md 52, lg 56. */
  size?: 'search' | 'md' | 'lg'
  error?: string
}

export function Input({ label, hideLabel, icon, prefix, size = 'md', error, id, ...rest }: Props) {
  const autoId = useId()
  const inputId = id ?? autoId
  const prefixId = `${inputId}-prefix`

  const errorId = `${inputId}-error`
  const describedBy = [prefix && prefixId, error && errorId].filter(Boolean).join(' ')

  return (
    <div className={styles.field}>
      <label htmlFor={inputId} className={hideLabel ? 'visually-hidden' : styles.label}>
        {label}
      </label>
      <div className={cx(styles.box, styles[size], error && styles.invalid)}>
        {icon && <span className={styles.icon}>{icon}</span>}
        {prefix && (
          <span id={prefixId} className={styles.prefix}>
            {prefix}
          </span>
        )}
        <input
          id={inputId}
          className={styles.input}
          aria-describedby={describedBy || undefined}
          aria-invalid={error ? true : undefined}
          {...rest}
        />
      </div>
      {error && (
        <span id={errorId} className={styles.error}>
          {error}
        </span>
      )}
    </div>
  )
}
