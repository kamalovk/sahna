import { useEffect, useState } from 'react'
import { loadDraft, saveDraft, type Draft } from '../api/drafts'

/** Черновик с сохранением на каждое изменение. */
export function useDraft() {
  const [draft, setDraft] = useState(loadDraft)
  const [saved, setSaved] = useState(true)
  useEffect(() => {
    document.documentElement.scrollTop = 0
  }, [])

  // Поверх сохранённого, а не своего состояния: картинка может дообработаться уже после
  // ухода с шага 1 и не должна затирать то, что изменили позже.
  const update = (patch: Partial<Draft>) => {
    const next = { ...loadDraft(), ...patch }
    setDraft(next)
    setSaved(saveDraft(next))
  }

  return { draft, update, saved }
}
