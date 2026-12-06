import { createApp } from './app.ts'
import { parseCommissionPercent } from './commission.ts'
import { openDefaultStore } from './db/open.ts'
import { ApiError } from './errors.ts'
import type { SendCode } from './services/auth.ts'

// SMS — мок: код виден только в консоли и только в разработке.
const sendCode: SendCode = async (phone, code) => {
  if (process.env.NODE_ENV !== 'development') {
    throw new ApiError(503, 'sms_unavailable', 'Отправка SMS не настроена')
  }
  console.log(`[SMS mock] ${phone}: ${code}`)
}

const port = Number(process.env.PORT ?? 3000)
const host = process.env.HOST ?? '127.0.0.1'

const commissionBps = parseCommissionPercent(process.env.SAHNA_COMMISSION_PERCENT)

const trustProxy = Number(process.env.SAHNA_TRUST_PROXY ?? 0)

createApp({ store: openDefaultStore(), sendCode, commissionBps, trustProxy }).listen(port, host, (error) => {
  if (error) throw error
  console.log(`Sahna API: http://${host}:${port}/api`)
})
