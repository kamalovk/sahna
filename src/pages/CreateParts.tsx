import { cx } from '../components/cx'
import { t } from '../i18n'
import styles from './Create.module.css'

export function CreateHeader({ title, step }: { title: string; step: 1 | 2 }) {
  return (
    <>
      <h1 className={styles.title}>{title}</h1>
      <span className={styles.step}>{t.create.step(step)}</span>
    </>
  )
}

export function Progress({ step }: { step: 1 | 2 }) {
  return (
    <div className={styles.progress} aria-hidden="true">
      <span className={styles.done} />
      <span className={cx(step === 2 && styles.done)} />
    </div>
  )
}
