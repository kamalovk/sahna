/** Из ввода или вставки («+7 700…», «8 700…») — цифры после +7, не больше 10. */
export function phoneDigits(input: string): string {
  let digits = input.replace(/\D/g, '')
  if (input.trim().startsWith('+7')) digits = digits.slice(1)
  else if (digits.length === 11 && /^[78]/.test(digits)) digits = digits.slice(1)
  return digits.slice(0, 10)
}

/** «7000000000» -> «700 000 00 00». */
export const formatPhone = (digits: string) =>
  [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 8), digits.slice(8, 10)]
    .filter(Boolean)
    .join(' ')
