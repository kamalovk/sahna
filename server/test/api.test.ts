import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { after, beforeEach, describe, test } from 'node:test'
import { createApp } from '../src/app.ts'
import { commissionOf, parseCommissionPercent } from '../src/commission.ts'
import { dateRange } from '../src/dates.ts'
import { openStore, type Store } from '../src/db/store.ts'
import { seed, DEMO_ORGANIZER_PHONE } from '../src/seed.ts'
import { base32Encode, totp } from '../src/totp.ts'

const START = Date.parse('2026-12-07T12:00:00+05:00')
let now = START
let store: Store
let base = ''
let server: ReturnType<ReturnType<typeof createApp>['listen']> | undefined
const codes = new Map<string, string>()

async function call(method: string, path: string, token?: string, body?: unknown) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}

const code = (r: { body: any }) => r.body.error.code

let phoneCounter = 0
const newPhone = () => `+7701${String(++phoneCounter).padStart(7, '0')}`

async function login(phone = newPhone()): Promise<string> {
  assert.equal((await call('POST', '/auth/request-code', undefined, { phone })).status, 200)
  const r = await call('POST', '/auth/verify', undefined, { phone, code: codes.get(phone) })
  assert.equal(r.status, 200)
  return r.body.token
}

const eventInput = (over: object = {}, type: object = {}) => ({
  title: 'Тестовый вечер',
  type: 'party',
  startsAt: '2026-12-20T21:00:00+05:00',
  venueName: 'Зал',
  status: 'published',
  ticketTypes: [{ name: 'Танцпол', price: 1000, quantity: 50, ...type }],
  ...over,
})

async function newEvent(over: object = {}, type: object = {}) {
  const organizer = await login()
  const r = await call('POST', '/events', organizer, eventInput(over, type))
  assert.equal(r.status, 201, JSON.stringify(r.body))
  return { organizer, id: r.body.id as number, typeId: r.body.ticketTypes[0].id as number }
}

type Ev = Awaited<ReturnType<typeof newEvent>>
const buy = (token: string, ev: Ev, quantity = 1) =>
  call('POST', `/events/${ev.id}/orders`, token, { ticketTypeId: ev.typeId, quantity, paymentMethod: 'kaspi' })

/** Раскупает все 50 мест; возвращает покупателей по 2 билета. */
async function sellOut(ev: Ev) {
  const buyers = []
  for (let i = 0; i < 25; i++) {
    const token = await login()
    const r = await buy(token, ev, 2)
    assert.equal(r.status, 201)
    buyers.push({ token, tickets: r.body.tickets as { id: number }[] })
  }
  return buyers
}

beforeEach(async () => {
  now = START
  server?.close()
  store?.close()
  store = openStore(':memory:')
  codes.clear()
  const app = createApp({ store, now: () => now, sendCode: async (phone, c) => void codes.set(phone, c) })
  server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server!.once('listening', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
})
after(() => {
  server?.close()
  store.close()
})

describe('вход', () => {
  const phone = '+77015550000'
  const request = () => call('POST', '/auth/request-code', undefined, { phone })
  const verify = (c: string) => call('POST', '/auth/verify', undefined, { phone, code: c })
  const wrong = () => (codes.get(phone) === '000000' ? '111111' : '000000')

  test('только +7, код не в ответе, пауза повторной отправки', async () => {
    assert.equal((await call('POST', '/auth/request-code', undefined, { phone: '+19995550000' })).status, 400)
    const first = await request()
    assert.ok(!JSON.stringify(first.body).includes(codes.get(phone)!))
    assert.equal(code(await request()), 'resend_too_soon')
    now += 60_000
    assert.equal((await request()).status, 200)
  })

  test('лимит попыток, срок действия, одноразовость', async () => {
    await request()
    for (let i = 0; i < 5; i++) assert.equal(code(await verify(wrong())), 'wrong_code')
    assert.equal(code(await verify(codes.get(phone)!)), 'too_many_attempts')
    now += 60_000
    await request()
    now += 5 * 60_000
    assert.equal(code(await verify(codes.get(phone)!)), 'code_expired')
    await request()
    assert.equal((await verify(codes.get(phone)!)).status, 200)
    assert.equal(code(await verify(codes.get(phone)!)), 'code_expired')
  })

  test('не больше 5 кодов в час', async () => {
    for (let i = 0; i < 5; i++) {
      assert.equal((await request()).status, 200)
      now += 60_000
    }
    assert.equal(code(await request()), 'too_many_codes')
  })

  test('сессия: профиль, выход', async () => {
    const token = await login()
    assert.equal((await call('GET', '/me', token)).body.city, 'Алматы')
    assert.equal((await call('PATCH', '/me', token, { theme: 'dark' })).body.theme, 'dark')
    assert.equal((await call('PATCH', '/me', token, { locale: 'kk' })).body.theme, 'dark')
    assert.equal((await call('POST', '/auth/logout', token)).status, 204)
    assert.equal((await call('GET', '/me', token)).status, 401)
    assert.equal((await call('POST', '/events', undefined, {})).status, 401)
    assert.equal((await call('POST', '/auth/verify', undefined, '{bad')).status, 400)
  })
})

describe('афиша', () => {
  test('сиды, поиск по-русски без учёта регистра, категории', async () => {
    await seed(store)
    assert.equal(await seed(store), false)
    const all = (await call('GET', '/events')).body
    assert.deepEqual(all.map((e: any) => [e.title, e.minPrice]), [
      ['Открытый микрофон', 2500],
      ['Джаз в подвале', 4000],
      ['Тихий Океан', 6000],
    ])
    assert.equal((await call('GET', `/events?q=${encodeURIComponent('ТИХИЙ')}`)).body.length, 1)
    assert.equal((await call('GET', '/events?q=%25')).body.length, 0)
    assert.equal((await call('GET', '/events?category=standup')).body.length, 1)
    assert.equal((await call('GET', `/events/${all[0].id}`)).body.ticketTypes[0].available, 50)
    assert.ok(await login(DEMO_ORGANIZER_PHONE))
  })
})

describe('быстрые даты', () => {
  const local = (text: string) => Date.parse(`${text}+05:00`)
  const range = (from: string, to: string) => ({ from: local(`${from}T00:00`), to: local(`${to}T00:00`) })

  test('сегодня, завтра, выходные по времени UTC+5', () => {
    const monday = local('2026-12-07T00:30')
    assert.deepEqual(dateRange('today', monday), range('2026-12-07', '2026-12-08'))
    assert.deepEqual(dateRange('tomorrow', monday), range('2026-12-08', '2026-12-09'))
    assert.deepEqual(dateRange('weekend', monday), range('2026-12-12', '2026-12-14'))
    assert.deepEqual(dateRange('weekend', local('2026-12-13T23:00')), range('2026-12-12', '2026-12-14'))
  })

  test('фильтр афиши по дате', async () => {
    await seed(store)
    const titles = async (query: string) => (await call('GET', `/events?${query}`)).body.map((e: any) => e.title)
    assert.deepEqual(await titles('date=weekend'), ['Джаз в подвале'])
    assert.deepEqual(await titles('date=today'), [])
    now = Date.parse('2026-12-10T12:00:00+05:00')
    assert.deepEqual(await titles('date=tomorrow&category=standup'), ['Открытый микрофон'])
    assert.equal((await call('GET', '/events?date=never')).status, 400)
  })
})

describe('комиссия', () => {
  test('ставка и округление до целых тенге', () => {
    assert.equal(parseCommissionPercent(undefined), 100)
    assert.equal(parseCommissionPercent('2.5'), 250)
    assert.throws(() => parseCommissionPercent('-1'))
    assert.throws(() => parseCommissionPercent('101'))
    assert.equal(commissionOf(6000, 100), 60)
    assert.equal(commissionOf(1050, 100), 11)
    assert.equal(commissionOf(1049, 100), 10)
  })

  test('платит организатор, видит только он, перепродажа не берётся дважды', async () => {
    assert.equal((await call('GET', '/config')).body.commissionPercent, 1)
    const ev = await newEvent()
    const [seller] = await sellOut(ev)
    const finance = async () => (await call('GET', `/events/${ev.id}`, ev.organizer)).body.finance
    assert.deepEqual(await finance(), { sales: 50000, refunds: 0, commission: 500, payout: 49500 })
    await call('POST', `/tickets/${seller!.tickets[0]!.id}/return`, seller!.token)
    const buyer = await login()
    const order = (await buy(buyer, ev)).body
    assert.equal(order.total, 1000)
    assert.equal(order.commission, undefined)
    assert.deepEqual(await finance(), { sales: 51000, refunds: 1000, commission: 500, payout: 49500 })
    assert.equal((await call('GET', `/events/${ev.id}`, buyer)).body.finance, undefined)
  })
})

describe('создание события', () => {
  test('минимумы и шаги', async () => {
    const token = await login()
    for (const type of [{ price: 0 }, { price: 750 }, { price: 1000.5 }, { quantity: 40 }, { quantity: 75 }]) {
      assert.equal((await call('POST', '/events', token, eventInput({}, type))).status, 400, JSON.stringify(type))
    }
    assert.equal((await call('POST', '/events', token, eventInput({ startsAt: '2026-12-01T21:00:00+05:00' }))).status, 400)
  })

  test('черновик виден и меняется только автором', async () => {
    const ev = await newEvent({ status: 'draft' })
    const other = await login()
    assert.equal((await call('GET', `/events/${ev.id}`)).status, 404)
    assert.equal((await call('GET', `/events/${ev.id}`, other)).status, 404)
    assert.equal((await call('PUT', `/events/${ev.id}`, other, eventInput())).status, 404)
    assert.equal((await call('POST', `/events/${ev.id}/publish`, other)).status, 404)
    assert.equal((await call('GET', '/me/events', other)).body.length, 0)
    assert.equal((await buy(other, ev)).status, 404)
    const edited = await call('PUT', `/events/${ev.id}`, ev.organizer, eventInput({ title: 'Новое', status: 'draft' }))
    assert.equal(edited.body.title, 'Новое')
    assert.equal((await call('POST', `/events/${ev.id}/publish`, ev.organizer)).body.status, 'published')
    assert.equal((await call('PUT', `/events/${ev.id}`, ev.organizer, eventInput())).status, 409)
  })
})

describe('покупка', () => {
  test('1–4 билета, лимит на аккаунт по всему событию', async () => {
    const ev = await newEvent({
      ticketTypes: [{ name: 'A', price: 1000, quantity: 50 }, { name: 'B', price: 1500, quantity: 50 }],
    })
    const token = await login()
    assert.equal((await buy(token, ev, 5)).status, 400)
    assert.equal((await buy(token, ev, 0)).status, 400)
    const r = await buy(token, ev, 3)
    assert.equal(r.body.total, 3000)
    assert.equal(r.body.tickets.length, 3)
    assert.equal(code(await buy(token, { ...ev, typeId: ev.typeId + 1 }, 2)), 'account_limit')
  })

  test('параллельные запросы не обходят лимит', async () => {
    const ev = await newEvent()
    const token = await login()
    const results = await Promise.all([buy(token, ev, 3), buy(token, ev, 3), buy(token, ev, 3)])
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409, 409])
  })

  test('нельзя купить больше остатка и после начала', async () => {
    const ev = await newEvent({}, { limitPerAccount: false })
    const token = await login()
    for (let i = 0; i < 12; i++) await buy(token, ev, 4)
    const results = await Promise.all([buy(token, ev, 2), buy(await login(), ev, 2)])
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409])
    now = Date.parse('2026-12-20T21:00:00+05:00')
    assert.equal(code(await buy(await login(), ev)), 'event_started')
  })

  test('чужие билеты не видны', async () => {
    const ev = await newEvent()
    const owner = await login()
    const ticketId = (await buy(owner, ev)).body.tickets[0].id
    const other = await login()
    for (const [method, path] of [['GET', ''], ['GET', '/secret'], ['POST', '/return']] as const) {
      assert.equal((await call(method, `/tickets/${ticketId}${path}`, other)).status, 404)
    }
    assert.equal((await call('GET', '/me/tickets', other)).body.length, 0)
    assert.equal((await call('GET', '/me/tickets', owner)).body.length, 1)
  })
})

describe('возврат и лист ожидания', () => {
  test('деньги только после покупки следующим по очереди', async () => {
    const ev = await newEvent()
    const [seller] = await sellOut(ev)
    const ticketId = seller!.tickets[0]!.id
    const first = await login()
    const second = await login()
    const outsider = await login()
    const join = (token: string) => call('POST', `/events/${ev.id}/waitlist`, token, { ticketTypeId: ev.typeId })
    assert.equal((await join(first)).body.position, 1)
    assert.equal((await join(second)).body.position, 2)

    const listed = (await call('POST', `/tickets/${ticketId}/return`, seller!.token)).body
    assert.equal(listed.status, 'listed_for_return')
    assert.equal(listed.refund, null)
    assert.equal(code(await buy(outsider, ev)), 'not_enough_tickets')
    assert.equal(code(await buy(second, ev)), 'not_enough_tickets')

    const bought = await buy(first, ev)
    assert.equal(bought.status, 201)
    const old = (await call('GET', `/tickets/${ticketId}`, seller!.token)).body
    assert.equal(old.status, 'returned')
    assert.equal(old.refund.amount, 1000)
    assert.equal(old.refund.paymentMethod, 'kaspi')
    assert.equal((await call('GET', `/tickets/${ticketId}/secret`, seller!.token)).status, 409)
    assert.equal(code(await buy(second, ev)), 'not_enough_tickets')
  })

  test('не купили до начала — билет остаётся и пускает на вход', async () => {
    const ev = await newEvent()
    const token = await login()
    const ticketId = (await buy(token, ev)).body.tickets[0].id
    assert.equal((await call('POST', `/events/${ev.id}/waitlist`, await login(), { ticketTypeId: ev.typeId })).status, 400)
    await call('POST', `/tickets/${ticketId}/return`, token)
    now = Date.parse('2026-12-20T21:00:00+05:00')
    const ticket = (await call('GET', `/tickets/${ticketId}`, token)).body
    assert.equal(ticket.status, 'active')
    assert.equal(ticket.refund, null)
    assert.equal(code(await call('POST', `/tickets/${ticketId}/return`, token)), 'event_started')
  })

  test('возврат отключён организатором', async () => {
    const ev = await newEvent({}, { refundAtFaceValue: false })
    const token = await login()
    const ticketId = (await buy(token, ev)).body.tickets[0].id
    assert.equal(code(await call('POST', `/tickets/${ticketId}/return`, token)), 'refund_disabled')
  })
})

describe('вход на событие', () => {
  test('TOTP совпадает с вектором RFC 6238', () => {
    const secret = base32Encode(Buffer.from('12345678901234567890'))
    assert.equal(totp(secret, 59_000, 30, 8), '94287082')
  })

  test('только организатор, один раз', async () => {
    // Токены выданы на 30 дней, поэтому часы не двигаем.
    const ev = await newEvent()
    const token = await login()
    const ticketId = (await buy(token, ev)).body.tickets[0].id
    const { secret } = (await call('GET', `/tickets/${ticketId}/secret`, token)).body
    const check = (who: string, c: string) => call('POST', `/events/${ev.id}/checkin`, who, { ticketId, code: c })
    assert.equal((await check(token, totp(secret, now))).status, 404)
    const another = await newEvent()
    assert.equal((await check(another.organizer, totp(secret, now))).status, 404)
    assert.equal(code(await check(ev.organizer, totp(secret, now - 120_000))), 'wrong_code')
    const results = await Promise.all([check(ev.organizer, totp(secret, now)), check(ev.organizer, totp(secret, now))])
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 409])
    assert.equal(code(await call('POST', `/tickets/${ticketId}/return`, token)), 'ticket_not_active')
  })
})
