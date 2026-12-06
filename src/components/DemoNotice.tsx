import { t } from '../i18n'
import styles from './DemoNotice.module.css'

/** Чтобы мок не приняли за настоящую продажу. */
export function DemoNotice() {
  return <p className={styles.notice}>{t.demo}</p>
}
