import { cx } from '../components/cx'
import { TabBar } from '../components/TabBar'
import { t } from '../i18n'
import styles from './Stub.module.css'

export function Stub({ title, tabs }: { title: string; tabs?: boolean }) {
  return (
    <>
      <main className={cx(styles.stub, !tabs && styles.bare)}>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.note}>{t.stub}</p>
      </main>
      {tabs && <TabBar />}
    </>
  )
}
