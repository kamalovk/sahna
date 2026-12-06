import type { ButtonHTMLAttributes } from 'react'
import { Link, type LinkProps } from 'react-router'
import { cx } from './cx'
import styles from './Button.module.css'

type Look = {
  /** outline — рамка цвета text, secondary — рамка outline, text — без рамки. */
  variant?: 'primary' | 'secondary' | 'outline' | 'text'
  /** lg 56, md 52, sm — «таблетка» 44, text-кнопка 48. */
  size?: 'lg' | 'md' | 'sm'
  block?: boolean
}

const classes = ({ variant = 'primary', size = 'lg', block }: Look, extra?: string) =>
  cx(styles.button, styles[variant], styles[size], block && styles.block, extra)

export function Button({
  variant,
  size,
  block,
  className,
  type = 'button',
  ...rest
}: Look & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type={type} className={classes({ variant, size, block }, className)} {...rest} />
}

/** Та же кнопка, но переход по маршруту. */
export function ButtonLink({ variant, size, block, className, ...rest }: Look & LinkProps) {
  return <Link className={classes({ variant, size, block }, className)} {...rest} />
}
