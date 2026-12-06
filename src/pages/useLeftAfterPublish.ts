import { useEffect, useState } from 'react'
import { useLocation, useNavigationType } from 'react-router'

// Записи истории с формой создания: посещённые и уже отработавшие после публикации.
const visited = new Set<string>()
const stale = new Set<string>()

/** Вызывается после публикации: формы позади в истории больше не нужны. */
export function leaveCreation() {
  visited.forEach((key) => stale.add(key))
  visited.clear()
}

/** true — на форму вернулись системным «назад» после публикации. */
export function useLeftAfterPublish() {
  const { key } = useLocation()
  const type = useNavigationType()
  const [left] = useState(() => type === 'POP' && stale.has(key))
  useEffect(() => {
    // У первой записи после загрузки ключ всегда один и тот же, по нему не отличить.
    if (key !== 'default') visited.add(key)
  }, [key])
  return left
}
