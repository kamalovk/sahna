// Комиссию Sahna платит организатор, цена для покупателя не меняется.
// Ставка хранится в сотых долях процента, чтобы считать в целых числах.
export const DEFAULT_COMMISSION_BPS = 100

/** Ставка в процентах из окружения: от 0 до 100, не больше двух знаков после точки. */
export function parseCommissionPercent(value: string | undefined): number {
  if (value === undefined || value === '') return DEFAULT_COMMISSION_BPS
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(value) || Number(value) > 100) {
    throw new Error(`SAHNA_COMMISSION_PERCENT: неверное значение "${value}"`)
  }
  return Math.round(Number(value) * 100)
}

/** Сумма в целых тенге, половина округляется вверх. */
export const commissionOf = (amount: number, bps: number) => Math.floor((amount * bps + 5000) / 10_000)
