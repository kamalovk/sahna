import qrcode from 'qrcode-generator'
import { t } from '../i18n'
import styles from './QrCode.module.css'

/** Настоящий QR-код, рисуется на устройстве. Всегда тёмный на белом, в обеих темах. */
export function QrCode({ value, label }: { value: string; label: string }) {
  const qr = qrcode(0, 'M')
  try {
    qr.addData(value)
    qr.make()
  } catch {
    // Значение не помещается в QR (повреждённые данные): сообщение вместо падения экрана.
    return <p role="alert">{t.ticket.qrFailed}</p>
  }
  const size = qr.getModuleCount()
  let path = ''
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (qr.isDark(row, col)) path += `M${col} ${row}h1v1h-1z`
    }
  }
  return (
    <div className={styles.frame}>
      <svg
        className={styles.code}
        viewBox={`0 0 ${size} ${size}`}
        shapeRendering="crispEdges"
        role="img"
        aria-label={label}
      >
        <path d={path} />
      </svg>
    </div>
  )
}
