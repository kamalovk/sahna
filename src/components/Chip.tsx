import type { ReactNode } from 'react'
import { cx } from './cx'
import styles from './Chip.module.css'

type Props = {
  children: ReactNode
  selected?: boolean
  onClick: () => void
}

/** Выбираемый чип (категории, тип события). */
export function Chip({ children, selected = false, onClick }: Props) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cx(styles.chip, selected && styles.selected)}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

/** Неинтерактивная метка (жанр, возраст). */
export function Tag({ children }: { children: ReactNode }) {
  return <span className={styles.tag}>{children}</span>
}
