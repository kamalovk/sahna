import { t } from '../i18n'
import styles from './Stub.module.css'

export function Stub({ title }: { title: string }) {
  return (
    <main className={styles.stub}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.note}>{t.stub}</p>
    </main>
  )
}
