import { useState } from 'react'
import { t } from '../i18n'
import { useUpdate } from '../platform/updates'
import { Button } from './Button'
import styles from './UpdateNotice.module.css'

export function UpdateNotice() {
  const update = useUpdate()
  // Отложенное предложение вернётся после перезапуска или со следующей версией.
  const [dismissed, setDismissed] = useState<unknown>(null)
  const shown = update !== null && update !== dismissed

  return (
    <div aria-live="polite" className={shown ? styles.bar : undefined}>
      {shown && (
        <>
          <span className={styles.text}>{t.update.available}</span>
          <Button size="sm" onClick={update}>
            {t.update.apply}
          </Button>
          <Button variant="text" size="sm" onClick={() => setDismissed(() => update)}>
            {t.update.later}
          </Button>
        </>
      )}
    </div>
  )
}
