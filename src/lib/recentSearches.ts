import { storage } from '../platform/storage'

const KEY = 'sahna.searches'
const LIMIT = 5

export function getRecentSearches(): string[] {
  try {
    const value: unknown = JSON.parse(storage.get(KEY) ?? '[]')
    return Array.isArray(value) ? value.filter((v) => typeof v === 'string').slice(0, LIMIT) : []
  } catch {
    return []
  }
}

const save = (list: string[]) => {
  storage.set(KEY, JSON.stringify(list))
  return list
}

const same = (a: string, b: string) => a.toLocaleLowerCase('ru') === b.toLocaleLowerCase('ru')

/** Новый запрос встаёт первым; возвращает обновлённый список. */
export function addRecentSearch(list: string[], query: string) {
  const value = query.trim()
  if (!value) return list
  return save([value, ...list.filter((item) => !same(item, value))].slice(0, LIMIT))
}

export const removeRecentSearch = (list: string[], query: string) =>
  save(list.filter((item) => item !== query))
