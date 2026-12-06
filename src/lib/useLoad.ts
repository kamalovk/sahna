import { useEffect, useMemo, useState } from 'react'

export type Load<T> = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: T }

/** Загрузка с повтором. loader должен быть стабильным (вне компонента или useCallback). */
export function useLoad<T>(loader: () => Promise<T>) {
  const [attempt, setAttempt] = useState(0)
  const request = useMemo(() => ({ loader, attempt }), [loader, attempt])
  const [done, setDone] = useState<{ request: object; load: Load<T> }>()

  useEffect(() => {
    let stale = false
    request.loader().then(
      (data) => !stale && setDone({ request, load: { status: 'ready', data } }),
      () => !stale && setDone({ request, load: { status: 'error' } }),
    )
    return () => {
      stale = true
    }
  }, [request])

  const load: Load<T> = done?.request === request ? done.load : { status: 'loading' }
  return { load, retry: () => setAttempt((n) => n + 1) }
}
