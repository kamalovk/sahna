import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react'
import { t } from '../i18n'
import styles from './CodeInput.module.css'

type Props = {
  /** По строке на ячейку: цифра или пусто. */
  value: string[]
  onChange: (value: string[]) => void
}

/** Ячейки для кода из SMS. Вставка и автоподстановка раскладывают весь код. */
export function CodeInput({ value, onChange }: Props) {
  const cells = useRef<Array<HTMLInputElement | null>>([])
  const focus = (i: number) => cells.current[Math.max(0, Math.min(i, value.length - 1))]?.focus()

  const fill = (from: number, digits: string) => {
    // Полный код всегда ложится с первой ячейки.
    const start = digits.length >= value.length ? 0 : from
    const next = [...value]
    for (let i = 0; i < digits.length && start + i < next.length; i++) next[start + i] = digits[i]
    onChange(next)
    focus(start + digits.length)
  }

  const change = (i: number, raw: string) => {
    let digits = raw.replace(/\D/g, '')
    // Цифру напечатали рядом со старой: берём новую.
    if (digits.length === 2 && value[i] && digits.includes(value[i])) {
      digits = digits.replace(value[i], '')
    }
    if (digits) fill(i, digits)
    else if (!raw) onChange(value.map((d, n) => (n === i ? '' : d)))
  }

  const paste = (i: number, event: ClipboardEvent) => {
    event.preventDefault()
    const digits = event.clipboardData.getData('text').replace(/\D/g, '')
    if (digits) fill(i, digits)
  }

  const keyDown = (i: number, event: KeyboardEvent) => {
    if (event.key === 'Backspace' && !value[i] && i > 0) {
      event.preventDefault()
      onChange(value.map((d, n) => (n === i - 1 ? '' : d)))
      focus(i - 1)
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      focus(i + (event.key === 'ArrowLeft' ? -1 : 1))
    }
  }

  return (
    <div role="group" aria-label={t.login.codeLabel} className={styles.cells}>
      {value.map((digit, i) => (
        // maxLength нельзя: он обрежет автоподстановку кода целиком.
        <input
          key={i}
          ref={(node) => {
            cells.current[i] = node
          }}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          autoFocus={i === 0}
          aria-label={t.login.digit(i + 1)}
          className={styles.cell}
          value={digit}
          onChange={(event) => change(i, event.target.value)}
          onPaste={(event) => paste(i, event)}
          onKeyDown={(event) => keyDown(i, event)}
          onFocus={(event) => event.target.select()}
        />
      ))}
    </div>
  )
}
