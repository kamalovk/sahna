import { useLocation, useNavigate } from 'react-router'
import { t } from '../i18n'
import { BackIcon, CloseIcon } from './icons'

type Props = {
  className: string
  /** Куда идти, если экран открыт по прямой ссылке. */
  fallback?: string
  disabled?: boolean
  size?: number
  /** Крестик вместо стрелки: выход из сценария. */
  close?: boolean
}

export function BackButton({ className, fallback = '/', disabled, size = 20, close }: Props) {
  const navigate = useNavigate()
  // key === 'default' — внутри приложения возвращаться некуда.
  // state.direct — то же после замены записи на самом экране.
  const { key, state } = useLocation()
  const direct = key === 'default' || state?.direct === true
  return (
    <button
      type="button"
      className={className}
      aria-label={close ? t.create.close : t.eventPage.back}
      disabled={disabled}
      onClick={() => (direct ? navigate(fallback, { replace: true, state: { direct: true } }) : navigate(-1))}
    >
      {close ? <CloseIcon size={size} /> : <BackIcon size={size} />}
    </button>
  )
}
