import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openStore } from './store.ts'

export function openDefaultStore() {
  const path = process.env.SAHNA_DB ?? fileURLToPath(new URL('../../data/sahna.db', import.meta.url))
  mkdirSync(dirname(path), { recursive: true })
  return openStore(path)
}
