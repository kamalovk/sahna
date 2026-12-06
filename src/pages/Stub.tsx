import { BackButton } from '../components/BackButton'
import { cx } from '../components/cx'
import { TabBar } from '../components/TabBar'
import { t } from '../i18n'
import styles from './Stub.module.css'

type Props = {
  title: string
  tabs?: boolean
  /** Показать «назад»; значение — куда идти при открытии по прямой ссылке. */
  back?: string
}

export function Stub({ title, tabs, back }: Props) {
  return (
    <>
      <main className={cx(styles.stub, !tabs && styles.bare)}>
        {back && <BackButton className={styles.back} fallback={back} />}
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.note}>{t.stub}</p>
      </main>
      {tabs && <TabBar />}
    </>
  )
}
