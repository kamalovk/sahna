import { useEffect, useRef, useState } from 'react'
import { loadDraft, saveDraft, type Draft } from '../api/drafts'

/** Черновик с сохранением на каждое изменение. */
export function useDraft() {
  const [draft, setDraft] = useState(loadDraft)
  const [saved, setSaved] = useState(true)
  // Последнее значение нужно сразу: картинка обрабатывается, пока печатают в полях.
  const latest = useRef(draft)

  useEffect(() => {
    document.documentElement.scrollTop = 0
  }, [])

  const update = (patch: Partial<Draft>) => {
    latest.current = { ...latest.current, ...patch }
    setDraft(latest.current)
    setSaved(saveDraft(latest.current))
  }

  return { draft, update, saved }
}
