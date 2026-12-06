// TOTP по RFC 6238 (HMAC-SHA1), совместим с server/src/totp.ts.
// SHA-1 свой: crypto.subtle недоступен по http не с localhost (проверка с телефона по сети).

export const TOTP_PERIOD = 15
export const TOTP_DIGITS = 6
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function base32Encode(bytes: Uint8Array): string {
  const bits = Array.from(bytes, (byte) => byte.toString(2).padStart(8, '0')).join('')
  return (bits.match(/.{1,5}/g) ?? [])
    .map((chunk) => ALPHABET[parseInt(chunk.padEnd(5, '0'), 2)])
    .join('')
}

function base32Decode(text: string): Uint8Array {
  const bits = Array.from(text, (c) => ALPHABET.indexOf(c).toString(2).padStart(5, '0')).join('')
  return Uint8Array.from(bits.match(/.{8}/g) ?? [], (byte) => parseInt(byte, 2))
}

export function sha1(data: Uint8Array): Uint8Array {
  const blocks = new Uint8Array((((data.length + 8) >> 6) + 1) * 64)
  blocks.set(data)
  blocks[data.length] = 0x80
  const view = new DataView(blocks.buffer)
  view.setUint32(blocks.length - 4, data.length * 8)

  const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]
  const w = new Int32Array(80)
  const rotate = (x: number, n: number) => (x << n) | (x >>> (32 - n))
  for (let offset = 0; offset < blocks.length; offset += 64) {
    for (let i = 0; i < 80; i++) {
      w[i] =
        i < 16 ? view.getInt32(offset + i * 4) : rotate(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1)
    }
    let [a, b, c, d, e] = h
    for (let i = 0; i < 80; i++) {
      const [f, k] =
        i < 20
          ? [(b & c) | (~b & d), 0x5a827999]
          : i < 40
            ? [b ^ c ^ d, 0x6ed9eba1]
            : i < 60
              ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc]
              : [b ^ c ^ d, 0xca62c1d6]
      const next = (rotate(a, 5) + f + e + k + w[i]) | 0
      e = d
      d = c
      c = rotate(b, 30)
      b = a
      a = next
    }
    ;[a, b, c, d, e].forEach((value, i) => (h[i] = (h[i] + value) | 0))
  }
  const out = new DataView(new ArrayBuffer(20))
  h.forEach((value, i) => out.setInt32(i * 4, value))
  return new Uint8Array(out.buffer)
}

function hmacSha1(key: Uint8Array, message: Uint8Array): Uint8Array {
  const block = new Uint8Array(64)
  block.set(key.length > 64 ? sha1(key) : key)
  const pad = (byte: number, tail: Uint8Array) =>
    sha1(Uint8Array.from([...block.map((value) => value ^ byte), ...tail]))
  return pad(0x5c, pad(0x36, message))
}

/** Номер 15-секундного интервала. */
export const totpStep = (timeMs: number) => Math.floor(timeMs / 1000 / TOTP_PERIOD)

export function totp(secret: string, timeMs: number): string {
  const counter = new DataView(new ArrayBuffer(8))
  counter.setBigUint64(0, BigInt(totpStep(timeMs)))
  const hash = hmacSha1(base32Decode(secret), new Uint8Array(counter.buffer))
  const value = new DataView(hash.buffer).getUint32(hash[19] & 0x0f) & 0x7fffffff
  return String(value % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0')
}
