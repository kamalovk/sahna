import qrcode from 'qrcode-generator'
import styles from './QrCode.module.css'

/** Настоящий QR-код, рисуется на устройстве. Всегда тёмный на белом, в обеих темах. */
export function QrCode({ value, label }: { value: string; label: string }) {
  const qr = qrcode(0, 'M')
  qr.addData(value)
  qr.make()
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
