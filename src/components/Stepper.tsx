import { t } from '../i18n'
import { cx } from './cx'
import { MinusIcon, PlusIcon } from './icons'
import styles from './Stepper.module.css'

type Props = {
  /** Что считаем — для подписей кнопок. */
  label: string
  value: number
  onChange: (value: number) => void
  min: number
  max?: number
  step?: number
  format?: (value: number) => string
  /** count — крупное короткое число, amount — широкое значение (цена, количество). */
  variant?: 'count' | 'amount'
}

export function Stepper({
  label,
  value,
  onChange,
  min,
  max = Infinity,
  step = 1,
  format = String,
  variant = 'count',
}: Props) {
  return (
    <div role="group" aria-label={label} className={cx(styles.stepper, styles[variant])}>
      <button
        type="button"
        className={styles.button}
        aria-label={t.stepper.decrease(label)}
        // aria-disabled, а не disabled: кнопка не теряет фокус на границе.
        aria-disabled={value <= min}
        onClick={() => value > min && onChange(Math.max(min, value - step))}
      >
        <MinusIcon size={18} />
      </button>
      <output className={styles.value}>{format(value)}</output>
      <button
        type="button"
        className={styles.button}
        aria-label={t.stepper.increase(label)}
        aria-disabled={value >= max}
        onClick={() => value < max && onChange(Math.min(max, value + step))}
      >
        <PlusIcon size={18} />
      </button>
    </div>
  )
}
