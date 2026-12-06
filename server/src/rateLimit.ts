// Ограничение запросов по IP: фиксированное окно в памяти одного процесса.
import type { RequestHandler } from 'express'
import { ApiError } from './errors.ts'

export function rateLimit(max: number, windowMs: number, now: () => number): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>()
  let sweepAt = 0
  return (req, res, next) => {
    const time = now()
    if (time >= sweepAt) {
      for (const [ip, entry] of hits) if (entry.resetAt <= time) hits.delete(ip)
      sweepAt = time + windowMs
    }
    const ip = req.ip ?? ''
    let entry = hits.get(ip)
    if (!entry || entry.resetAt <= time) hits.set(ip, (entry = { count: 0, resetAt: time + windowMs }))
    if (++entry.count > max) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - time) / 1000)))
      throw new ApiError(429, 'too_many_requests', 'Слишком много запросов, попробуйте позже')
    }
    next()
  }
}
