import { cx } from './cx'
import styles from './Segmented.module.css'

type Option<T> = { value: T; label: string; disabled?: boolean }

type Props<T> = {
  label: string
  value: T
  options: Array<Option<T>>
  onChange: (value: T) => void
  /** lg — крупнее и с рамкой line, как на экране входа. */
  size?: 'md' | 'lg'
}

/** Переключатель из нескольких вариантов в общей рамке (язык, тема). */
export function Segmented<T extends string>({ label, value, options, onChange, size = 'md' }: Props<T>) {
  return (
    <div role="group" aria-label={label} className={cx(styles.group, size === 'lg' && styles.lg)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          disabled={option.disabled}
          className={cx(styles.option, value === option.value && styles.selected)}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
