import { useCallback, useEffect, useState } from 'react'
import { isPast } from './filterEvents'

/**
 * Началось ли событие. Перерисовывает экран, когда начало наступает при открытом экране.
 * check — перепроверить сразу, не дожидаясь таймера.
 */
export function useStarted(startsAt: string | undefined) {
  const [, setSeen] = useState(false)
  const check = useCallback(() => {
    if (startsAt !== undefined) setSeen(isPast({ startsAt }))
  }, [startsAt])
  useEffect(() => {
    const timer = setInterval(check, 500)
    return () => clearInterval(timer)
  }, [check])
  return [startsAt !== undefined && isPast({ startsAt }), check] as const
}
