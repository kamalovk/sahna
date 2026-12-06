import { useId } from 'react'
import styles from './Switch.module.css'

type Props = {
  title: string
  description?: string
  checked: boolean
  onChange: (checked: boolean) => void
}

/** Строка настройки с переключателем. */
export function Switch({ title, description, checked, onChange }: Props) {
  const id = useId()
  return (
    <div className={styles.row}>
      <div className={styles.text}>
        <span id={`${id}-title`} className={styles.title}>
          {title}
        </span>
        {description && (
          <span id={`${id}-desc`} className={styles.description}>
            {description}
          </span>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-title`}
        aria-describedby={description ? `${id}-desc` : undefined}
        className={styles.control}
        onClick={() => onChange(!checked)}
      >
        <span className={styles.track}>
          <span className={styles.knob} />
        </span>
      </button>
    </div>
  )
}
