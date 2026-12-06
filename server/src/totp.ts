// TOTP по RFC 6238 (HMAC-SHA1). Секрет — base32.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export const TOTP_PERIOD = 15
export const TOTP_DIGITS = 6
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function base32Encode(bytes: Uint8Array): string {
  let bits = ''
  for (const byte of bytes) bits += byte.toString(2).padStart(8, '0')
  return (bits.match(/.{1,5}/g) ?? []).map((chunk) => ALPHABET[parseInt(chunk.padEnd(5, '0'), 2)]).join('')
}

function base32Decode(text: string): Buffer {
  const bits = [...text].map((char) => ALPHABET.indexOf(char).toString(2).padStart(5, '0')).join('')
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((byte) => parseInt(byte, 2)))
}

export const newSecret = () => base32Encode(randomBytes(20))

export function totp(secret: string, timeMs: number, period = TOTP_PERIOD, digits = TOTP_DIGITS): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(timeMs / 1000 / period)))
  const hash = createHmac('sha1', base32Decode(secret)).update(counter).digest()
  const offset = hash[hash.length - 1]! & 0x0f
  const value = hash.readUInt32BE(offset) & 0x7fffffff
  return String(value % 10 ** digits).padStart(digits, '0')
}

/** Принимает соседние интервалы: часы телефона и сканера могут расходиться. */
export function verifyTotp(secret: string, code: string, timeMs: number): boolean {
  const given = Buffer.from(code)
  return [-1, 0, 1].some((step) => {
    const expected = Buffer.from(totp(secret, timeMs + step * TOTP_PERIOD * 1000))
    return expected.length === given.length && timingSafeEqual(expected, given)
  })
}
