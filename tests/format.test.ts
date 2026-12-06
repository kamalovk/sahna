import { describe, expect, it } from 'vitest'
import { formatMoney, formatNumber } from '../src/lib/format'

const N = ' '

describe('формат денег', () => {
  it.each([
    [0, `0${N}₸`],
    [500, `500${N}₸`],
    [1000, `1${N}000${N}₸`],
    [12000, `12${N}000${N}₸`],
    [100000, `100${N}000${N}₸`],
    [1234567, `1${N}234${N}567${N}₸`],
  ])('%i', (value, expected) => {
    expect(formatMoney(value)).toBe(expected)
  })

  it('не содержит обычных пробелов', () => {
    expect(formatMoney(1234567)).not.toContain(' ')
    expect(formatNumber(1234567)).toBe(`1${N}234${N}567`)
  })
})
