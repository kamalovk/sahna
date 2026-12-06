import express, { type ErrorRequestHandler, type Request } from 'express'
import { DEFAULT_COMMISSION_BPS } from './commission.ts'
import { DATE_FILTERS } from './dates.ts'
import type { Store } from './db/store.ts'
import { ApiError, notFound } from './errors.ts'
import { rateLimit } from './rateLimit.ts'
import * as auth from './services/auth.ts'
import * as events from './services/events.ts'
import * as tickets from './services/tickets.ts'
import { CATEGORIES, PAYMENT_METHODS, type User } from './types.ts'
import * as v from './validate.ts'

export interface AppOptions {
  store: Store
  sendCode: auth.SendCode
  now?: () => number
  /** Комиссия Sahna в сотых долях процента. */
  commissionBps?: number
  /** Запросов с одного IP в час. */
  ipLimits?: { requestCode: number; verify: number }
  /** Число доверенных обратных прокси перед сервером (для настоящего IP клиента). */
  trustProxy?: number
}

export function createApp({
  store,
  sendCode,
  now = Date.now,
  commissionBps = DEFAULT_COMMISSION_BPS,
  ipLimits = { requestCode: 20, verify: 60 },
  trustProxy = 0,
}: AppOptions) {
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', trustProxy)
  app.use(express.json())
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })

  const bearer = (req: Request) => req.get('authorization')?.match(/^Bearer (\S+)$/)?.[1]

  async function optionalUser(req: Request): Promise<User | null> {
    const token = bearer(req)
    if (!token) return null
    return (await store.tx((repo) => repo.getSessionUser(auth.sha256(token), now()))) ?? null
  }

  async function requireUser(req: Request): Promise<User> {
    const user = await optionalUser(req)
    if (!user) throw new ApiError(401, 'unauthorized', 'Нужен вход')
    return user
  }

  const api = express.Router()

  api.get('/config', (_req, res) => {
    res.json({ commissionPercent: commissionBps / 100 })
  })

  const hour = 3_600_000
  api.post('/auth/request-code', rateLimit(ipLimits.requestCode, hour, now), async (req, res) => {
    const phone = auth.normalizePhone(v.object(req.body).phone)
    res.json(await auth.requestCode(store, sendCode, phone, now()))
  })
  api.post('/auth/verify', rateLimit(ipLimits.verify, hour, now), async (req, res) => {
    const body = v.object(req.body)
    const phone = auth.normalizePhone(body.phone)
    const requestId = v.string(body.requestId, 'requestId', 64)
    res.json(await auth.verifyCode(store, phone, requestId, v.string(body.code, 'code', 6), now()))
  })
  api.post('/auth/logout', async (req, res) => {
    await requireUser(req)
    await store.tx((repo) => repo.deleteSession(auth.sha256(bearer(req)!)))
    res.status(204).end()
  })

  api.get('/me', async (req, res) => {
    res.json(await requireUser(req))
  })
  api.patch('/me', async (req, res) => {
    const user = await requireUser(req)
    const body = v.object(req.body)
    const updated: User = {
      ...user,
      locale: body.locale === undefined ? user.locale : v.oneOf(body.locale, 'locale', ['ru', 'kk']),
      theme: body.theme === undefined ? user.theme : v.oneOf(body.theme, 'theme', ['system', 'light', 'dark']),
      city: body.city === undefined ? user.city : v.string(body.city, 'city', 60),
    }
    await store.tx((repo) => repo.updateUser(updated))
    res.json(updated)
  })
  api.get('/me/tickets', async (req, res) => {
    res.json(await tickets.listTickets(store, await requireUser(req), now()))
  })
  api.get('/me/events', async (req, res) => {
    res.json(await events.listOwnEvents(store, await requireUser(req), now()))
  })

  api.get('/events', async (req, res) => {
    const q = v.optional(req.query.q, (x) => v.string(x, 'q', 100))
    const category = v.optional(req.query.category, (x) => v.oneOf(x, 'category', CATEGORIES))
    const date = v.optional(req.query.date, (x) => v.oneOf(x, 'date', DATE_FILTERS))
    res.json(await events.listEvents(store, { query: q, category, date }, now()))
  })
  api.get('/events/:id', async (req, res) => {
    res.json(await events.getEvent(store, v.id(req.params.id), await optionalUser(req), now()))
  })
  api.post('/events', async (req, res) => {
    res.status(201).json(await events.createEvent(store, await requireUser(req), req.body, now()))
  })
  api.put('/events/:id', async (req, res) => {
    const user = await requireUser(req)
    res.json(await events.updateDraft(store, user, v.id(req.params.id), req.body, now()))
  })
  api.post('/events/:id/publish', async (req, res) => {
    res.json(await events.publishEvent(store, await requireUser(req), v.id(req.params.id), now()))
  })

  api.post('/events/:id/orders', async (req, res) => {
    const user = await requireUser(req)
    const body = v.object(req.body)
    const order = {
      ticketTypeId: v.id(body.ticketTypeId),
      quantity: v.integer(body.quantity, 'quantity', 1, tickets.MAX_PER_ORDER),
      paymentMethod: v.oneOf(body.paymentMethod, 'paymentMethod', PAYMENT_METHODS),
    }
    const key = v.optional(req.get('idempotency-key'), (x) => v.string(x, 'Idempotency-Key', 100))
    const eventId = v.id(req.params.id)
    res.status(201).json(await tickets.buyTickets(store, user, eventId, { ...order, idempotencyKey: key }, commissionBps, now()))
  })
  api.post('/events/:id/waitlist', async (req, res) => {
    const user = await requireUser(req)
    const typeId = v.id(v.object(req.body).ticketTypeId)
    res.json(await tickets.joinWaitlist(store, user, v.id(req.params.id), typeId, now()))
  })
  api.delete('/events/:id/waitlist/:ticketTypeId', async (req, res) => {
    const user = await requireUser(req)
    await tickets.leaveWaitlist(store, user, v.id(req.params.id), v.id(req.params.ticketTypeId), now())
    res.status(204).end()
  })
  api.post('/events/:id/checkin', async (req, res) => {
    const user = await requireUser(req)
    const body = v.object(req.body)
    const code = v.string(body.code, 'code', 6)
    res.json(await tickets.checkIn(store, user, v.id(req.params.id), v.id(body.ticketId), code, now()))
  })

  api.get('/tickets/:id', async (req, res) => {
    res.json(await tickets.getTicket(store, await requireUser(req), v.id(req.params.id), now()))
  })
  api.get('/tickets/:id/secret', async (req, res) => {
    res.json(await tickets.ticketSecret(store, await requireUser(req), v.id(req.params.id)))
  })
  api.post('/tickets/:id/return', async (req, res) => {
    res.json(await tickets.returnTicket(store, await requireUser(req), v.id(req.params.id), now()))
  })

  app.use('/api', api)
  app.use(() => {
    throw notFound()
  })

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof ApiError) {
      res.status(error.status).json({ error: { code: error.code, message: error.message } })
    } else if (error?.status >= 400 && error.status < 500) {
      // Ошибки разбора тела от express.json.
      res.status(error.status).json({ error: { code: 'invalid_input', message: 'Неверный запрос' } })
    } else {
      console.error(error)
      res.status(500).json({ error: { code: 'internal', message: 'Ошибка сервера' } })
    }
  }
  app.use(onError)

  return app
}
