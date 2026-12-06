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
/** За 2 часа до начала тестового события (двери не заданы). */
const ENTRY_OPEN = Date.parse('2026-12-20T19:00:00+05:00')
const MINUTE = 60_000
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
  const sent = await call('POST', '/auth/request-code', undefined, { phone })
  assert.equal(sent.status, 200)
  const { requestId } = sent.body
  const r = await call('POST', '/auth/verify', undefined, { phone, requestId, code: codes.get(phone) })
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

async function start(options: Partial<Parameters<typeof createApp>[0]> = {}) {
  server?.close()
  const app = createApp({
    store,
    now: () => now,
    sendCode: async (phone, c) => void codes.set(phone, c),
    // Все тесты идут с одного IP; сами лимиты проверяются отдельно.
    ipLimits: { requestCode: 1000, verify: 1000 },
    ...options,
  })
  server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server!.once('listening', resolve))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
}

beforeEach(async () => {
  now = START
  store?.close()
  store = openStore(':memory:')
  codes.clear()
  await start()
})
after(() => {
  server?.close()
  store.close()
})

describe('вход', () => {
  const phone = '+77015550000'
  let requestId = ''
  const request = async () => {
    const r = await call('POST', '/auth/request-code', undefined, { phone })
    if (r.status === 200) requestId = r.body.requestId
    return r
  }
  const verify = (c: string, id = requestId) => call('POST', '/auth/verify', undefined, { phone, requestId: id, code: c })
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

  test('посторонний не может сжечь или затереть код жертвы', async () => {
    await request()
    const victim = { id: requestId, code: codes.get(phone)! }
    for (let i = 0; i < 10; i++) assert.equal(code(await verify('000000', 'guess')), 'code_expired')
    now += 60_000
    await request() // запрос постороннего на тот же номер
    for (let i = 0; i < 6; i++) await verify(wrong())
    assert.equal((await verify(victim.code, victim.id)).status, 200)
  })

  test('SMS уходит после commit; при ошибке пауза откатывается', async () => {
    let fail = true
    await start({
      sendCode: async (to, c) => {
        // Внутри транзакции этот вызов встал бы в очередь за ней и завис.
        await store.tx(async () => {})
        if (fail) throw new Error('провайдер недоступен')
        codes.set(to, c)
      },
    })
    const log = console.error
    console.error = () => {}
    try {
      for (let i = 0; i < 6; i++) assert.equal((await request()).status, 500)
    } finally {
      console.error = log
    }
    fail = false
    assert.equal((await request()).status, 200)
    assert.equal((await verify(codes.get(phone)!)).status, 200)
  })

  test('лимит запросов по IP на отправку и проверку', async () => {
    await start({ ipLimits: { requestCode: 2, verify: 3 } })
    const send = (n: number) => call('POST', '/auth/request-code', undefined, { phone: `+7702000000${n}` })
    assert.equal((await send(1)).status, 200)
    assert.equal((await send(2)).status, 200)
    assert.equal(code(await send(3)), 'too_many_requests')
    for (let i = 0; i < 3; i++) assert.equal(code(await verify('000000', 'x')), 'code_expired')
    assert.equal(code(await verify('000000', 'x')), 'too_many_requests')
    now += 3_600_000
    assert.equal((await send(3)).status, 200)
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

describe('замечания ревью', () => {
  const join = (token: string, ev: Ev) => call('POST', `/events/${ev.id}/waitlist`, token, { ticketTypeId: ev.typeId })
  const giveBack = (token: string, ticketId: number) => call('POST', `/tickets/${ticketId}/return`, token)
  const typeFor = async (ev: Ev, token?: string, index = 0) =>
    (await call('GET', `/events/${ev.id}`, token)).body.ticketTypes[index]

  test('упёршиеся в лимит не встают в очередь и не блокируют её', async () => {
    const ev = await newEvent({
      ticketTypes: [{ name: 'A', price: 1000, quantity: 50 }, { name: 'B', price: 1000, quantity: 50 }],
    })
    const buyers = await sellOut(ev)
    const stuck = await login()
    const next = await login()
    await join(stuck, ev)
    await join(next, ev)
    // Первый в очереди добрал лимит билетами другого типа.
    assert.equal((await buy(stuck, { ...ev, typeId: ev.typeId + 1 }, 4)).status, 201)
    assert.equal(code(await join(stuck, ev)), 'account_limit')
    await giveBack(buyers[0]!.token, buyers[0]!.tickets[0]!.id)
    assert.equal((await buy(next, ev)).status, 201)
  })

  test('излишек возвратов доступен всем, soldOut это отражает', async () => {
    const ev = await newEvent()
    const buyers = await sellOut(ev)
    const waiting = await login()
    await join(waiting, ev)
    await giveBack(buyers[0]!.token, buyers[0]!.tickets[0]!.id)
    assert.deepEqual([(await typeFor(ev)).available, (await typeFor(ev)).soldOut], [0, true])
    await giveBack(buyers[0]!.token, buyers[0]!.tickets[1]!.id)
    assert.deepEqual([(await typeFor(ev)).available, (await typeFor(ev)).soldOut], [1, false])
    const outsider = await login()
    assert.equal((await join(outsider, ev)).status, 400)
    assert.equal(code(await buy(outsider, ev, 2)), 'not_enough_tickets')
    assert.equal((await buy(outsider, ev)).status, 201)
    assert.equal((await buy(waiting, ev)).status, 201)
  })

  test('повтор покупки с тем же ключом не создаёт второй заказ', async () => {
    const ev = await newEvent()
    const token = await login()
    const send = async (key: string, quantity: number, who = token) => {
      const response = await fetch(`${base}/events/${ev.id}/orders`, {
        method: 'POST',
        headers: { authorization: `Bearer ${who}`, 'content-type': 'application/json', 'idempotency-key': key },
        body: JSON.stringify({ ticketTypeId: ev.typeId, quantity, paymentMethod: 'card' }),
      })
      return { status: response.status, body: (await response.json()) as any }
    }
    const [first, second] = await Promise.all([send('k1', 4), send('k1', 4)])
    assert.deepEqual([first.status, second.status], [201, 201])
    assert.equal(first.body.id, second.body.id)
    assert.equal(second.body.tickets.length, 4)
    assert.equal((await call('GET', '/me/tickets', token)).body.length, 4)
    assert.equal(code(await send('k1', 1)), 'idempotency_conflict')
    assert.notEqual((await send('k1', 4, await login())).body.id, first.body.id)
  })

  test('несуществующие даты отклоняются', async () => {
    const token = await login()
    for (const startsAt of ['2027-02-30T20:00:00+05:00', '2027-02-29T20:00:00+05:00', '2027-04-31T20:00:00+05:00',
      '2027-13-01T20:00:00+05:00', '2027-01-10T24:00:00+05:00', '2027-01-10T20:60:00+05:00']) {
      assert.equal((await call('POST', '/events', token, eventInput({ startsAt }))).status, 400, startsAt)
    }
    const leap = eventInput({ startsAt: '2028-02-29T20:00:00+05:00' })
    assert.equal((await call('POST', '/events', token, leap)).status, 201)
  })

  test('DELETE листа ожидания чужого черновика — 404', async () => {
    const ev = await newEvent({ status: 'draft' })
    const path = `/events/${ev.id}/waitlist/${ev.typeId}`
    assert.equal((await call('DELETE', path, await login())).status, 404)
    assert.equal((await call('DELETE', path, ev.organizer)).status, 204)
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
    const ev = await newEvent()
    const token = await login()
    now = ENTRY_OPEN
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

describe('30 минут на выкуп', () => {
  const join = (token: string, ev: Ev) => call('POST', `/events/${ev.id}/waitlist`, token, { ticketTypeId: ev.typeId })
  const giveBack = (token: string, ticketId: number) => call('POST', `/tickets/${ticketId}/return`, token)
  const view = async (ev: Ev, token?: string) => (await call('GET', `/events/${ev.id}`, token)).body.ticketTypes[0]

  /** Распроданное событие, два ждущих и посторонний; продавец ещё ничего не выставил. */
  async function setup() {
    const ev = await newEvent()
    const [seller] = await sellOut(ev)
    const first = await login()
    const second = await login()
    await join(first, ev)
    await join(second, ev)
    return { ev, seller: seller!, first, second, outsider: await login() }
  }

  test('первому 30 минут, затем следующему, затем всем', async () => {
    const { ev, seller, first, second, outsider } = await setup()
    await giveBack(seller.token, seller.tickets[0]!.id)
    assert.equal((await view(ev, first)).offerExpiresAt, new Date(START + 30 * MINUTE).toISOString())
    assert.equal((await view(ev, second)).available, 0)

    now = START + 30 * MINUTE - 1
    assert.equal(code(await buy(second, ev)), 'not_enough_tickets')
    now = START + 30 * MINUTE
    assert.equal(code(await buy(first, ev)), 'not_enough_tickets')
    assert.equal((await view(ev, second)).offerExpiresAt, new Date(START + 60 * MINUTE).toISOString())
    assert.equal(code(await buy(outsider, ev)), 'not_enough_tickets')

    now = START + 60 * MINUTE
    assert.deepEqual([(await view(ev)).available, (await view(ev)).soldOut], [1, false])
    assert.equal((await buy(outsider, ev)).status, 201)
  })

  test('окна идут по времени, даже если никто не обращался', async () => {
    const { ev, seller, outsider } = await setup()
    await giveBack(seller.token, seller.tickets[0]!.id)
    now = START + 5 * 60 * MINUTE
    assert.equal((await buy(outsider, ev)).status, 201)
  })

  test('не купивший не блокирует возврат; пропустивший может купить, когда открыто всем', async () => {
    const { ev, seller, first } = await setup()
    const id = seller.tickets[0]!.id
    await giveBack(seller.token, id)
    now = START + 60 * MINUTE
    assert.equal((await buy(first, ev)).status, 201)
    assert.equal((await call('GET', `/tickets/${id}`, seller.token)).body.refund.amount, 1000)
  })

  test('вышедший из очереди передаёт окно следующему сразу, повторный вход окно не возвращает', async () => {
    const { ev, seller, first, second } = await setup()
    await giveBack(seller.token, seller.tickets[0]!.id)
    now = START + 10 * MINUTE
    await call('DELETE', `/events/${ev.id}/waitlist/${ev.typeId}`, first)
    assert.equal((await view(ev, second)).offerExpiresAt, new Date(START + 40 * MINUTE).toISOString())
    assert.equal((await join(first, ev)).status, 200)
    now = START + 40 * MINUTE
    // Оба пропустили этот билет — он открыт всем.
    assert.equal((await view(ev)).available, 1)
  })

  test('два билета — двум первым, каждый проходит очередь', async () => {
    const { ev, seller, first, second, outsider } = await setup()
    await giveBack(seller.token, seller.tickets[0]!.id)
    await giveBack(seller.token, seller.tickets[1]!.id)
    for (const token of [first, second]) assert.equal((await view(ev, token)).available, 1)
    assert.equal((await view(ev, outsider)).available, 0)
    now = START + 30 * MINUTE
    for (const token of [first, second]) assert.equal((await view(ev, token)).available, 1)
    assert.equal((await view(ev, outsider)).available, 0)
    now = START + 60 * MINUTE
    assert.equal((await view(ev, outsider)).available, 2)
  })
})

describe('окно прохода', () => {
  async function attempt(over: object, at: string) {
    now = START
    const ev = await newEvent(over)
    const token = await login()
    const ticketId = (await buy(token, ev)).body.tickets[0].id
    const { secret } = (await call('GET', `/tickets/${ticketId}/secret`, token)).body
    now = Date.parse(at)
    return call('POST', `/events/${ev.id}/checkin`, ev.organizer, { ticketId, code: totp(secret, now) })
  }

  test('за 2 часа до открытия дверей', async () => {
    const doors = { doorsAt: '2026-12-20T20:00:00+05:00' }
    assert.equal(code(await attempt(doors, '2026-12-20T17:59:59+05:00')), 'entry_not_open')
    assert.equal((await attempt(doors, '2026-12-20T18:00:00+05:00')).status, 200)
  })

  test('без дверей — за 2 часа до начала', async () => {
    assert.equal(code(await attempt({}, '2026-12-20T18:59:59+05:00')), 'entry_not_open')
    assert.equal((await attempt({}, '2026-12-20T19:00:00+05:00')).status, 200)
  })
})

describe('дополнительные границы', () => {
  const join = (token: string, ev: Ev) => call('POST', `/events/${ev.id}/waitlist`, token, { ticketTypeId: ev.typeId })
  const giveBack = (token: string, ticketId: number) => call('POST', `/tickets/${ticketId}/return`, token)
  const secretOf = async (token: string, id: number) => (await call('GET', `/tickets/${id}/secret`, token)).body.secret as string

  test('сессия живёт 30 дней', async () => {
    const token = await login()
    now += 30 * 24 * 3_600_000 - 1
    assert.equal((await call('GET', '/me', token)).status, 200)
    now += 1
    assert.equal((await call('GET', '/me', token)).status, 401)
  })

  test('TOTP: допуск ровно один интервал, в обе стороны', async () => {
    const ev = await newEvent()
    const token = await login()
    const tickets = (await buy(token, ev, 3)).body.tickets as { id: number }[]
    now = ENTRY_OPEN
    const check = async (id: number, shift: number) =>
      call('POST', `/events/${ev.id}/checkin`, ev.organizer, { ticketId: id, code: totp(await secretOf(token, id), now + shift) })
    assert.equal(code(await check(tickets[0]!.id, -30_000)), 'wrong_code')
    assert.equal(code(await check(tickets[0]!.id, 30_000)), 'wrong_code')
    assert.equal((await check(tickets[0]!.id, -15_000)).status, 200)
    assert.equal((await check(tickets[1]!.id, 15_000)).status, 200)
  })

  test('выход из очереди освобождает придержанный билет', async () => {
    const ev = await newEvent()
    const [seller] = await sellOut(ev)
    const waiting = await login()
    const outsider = await login()
    await join(waiting, ev)
    await giveBack(seller!.token, seller!.tickets[0]!.id)
    assert.equal(code(await buy(outsider, ev)), 'not_enough_tickets')
    assert.equal((await call('DELETE', `/events/${ev.id}/waitlist/${ev.typeId}`, waiting)).status, 204)
    assert.equal((await buy(outsider, ev)).status, 201)
  })

  test('свой выставленный билет не выкупить; раньше выставленный продаётся первым', async () => {
    const ev = await newEvent()
    const [first, second] = await sellOut(ev)
    await giveBack(second!.token, second!.tickets[0]!.id)
    assert.equal(code(await buy(second!.token, ev)), 'not_enough_tickets')
    now += 1000
    await giveBack(first!.token, first!.tickets[0]!.id)
    assert.equal((await buy(await login(), ev)).status, 201)
    const status = async (b: typeof first) => (await call('GET', `/tickets/${b!.tickets[0]!.id}`, b!.token)).body.status
    assert.deepEqual([await status(second), await status(first)], ['returned', 'listed_for_return'])
  })

  test('сначала свободные места, потом возвраты', async () => {
    const ev = await newEvent()
    const token = await login()
    const id = (await buy(token, ev)).body.tickets[0].id
    await giveBack(token, id)
    await buy(await login(), ev, 4)
    assert.equal((await call('GET', `/tickets/${id}`, token)).body.status, 'listed_for_return')
  })

  test('прошедший по выставленному билету не получает возврата и билет не продаётся', async () => {
    const ev = await newEvent()
    const [seller] = await sellOut(ev)
    const id = seller!.tickets[0]!.id
    await giveBack(seller!.token, id)
    now = ENTRY_OPEN
    const c = totp(await secretOf(seller!.token, id), now)
    assert.equal((await call('POST', `/events/${ev.id}/checkin`, ev.organizer, { ticketId: id, code: c })).status, 200)
    assert.equal(code(await buy(await login(), ev)), 'not_enough_tickets')
    assert.equal((await call('GET', `/tickets/${id}`, seller!.token)).body.refund, null)
  })

  test('профиль, ключ идемпотентности и фильтры отклоняют неверный ввод', async () => {
    const ev = await newEvent()
    const token = await login()
    for (const body of [{ locale: 'en' }, { theme: 'blue' }, { city: '  ' }]) {
      assert.equal((await call('PATCH', '/me', token, body)).status, 400, JSON.stringify(body))
    }
    const long = await fetch(`${base}/events/${ev.id}/orders`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'idempotency-key': 'k'.repeat(101) },
      body: JSON.stringify({ ticketTypeId: ev.typeId, quantity: 1, paymentMethod: 'card' }),
    })
    assert.equal(long.status, 400)
    assert.equal((await call('GET', '/events?category=opera')).status, 400)
  })

  test('нечисловые id (true, массив) отклоняются', async () => {
    const ev = await newEvent()
    const token = await login()
    for (const ticketTypeId of [true, [ev.typeId]]) {
      const r = await call('POST', `/events/${ev.id}/orders`, token, { ticketTypeId, quantity: 1, paymentMethod: 'card' })
      assert.equal(r.status, 400, JSON.stringify(ticketTypeId))
    }
  })
})

describe('выкуп и проход: деньги, очерёдность, время', () => {
  const join = (token: string, ev: Ev) => call('POST', `/events/${ev.id}/waitlist`, token, { ticketTypeId: ev.typeId })
  const leave = (token: string, ev: Ev) => call('DELETE', `/events/${ev.id}/waitlist/${ev.typeId}`, token)
  const giveBack = (token: string, ticketId: number) => call('POST', `/tickets/${ticketId}/return`, token)
  const view = async (ev: Ev, token?: string) => (await call('GET', `/events/${ev.id}`, token)).body.ticketTypes[0]
  const ticketOf = async (token: string, id: number) => (await call('GET', `/tickets/${id}`, token)).body
  const at = (minutes: number) => new Date(START + minutes * MINUTE).toISOString()
  const EVENT_START = Date.parse('2026-12-20T21:00:00+05:00')

  async function setup(waiting: number) {
    const ev = await newEvent()
    const sellers = await sellOut(ev)
    const queue: string[] = []
    for (let i = 0; i < waiting; i++) {
      const token = await login()
      assert.equal((await join(token, ev)).status, 200)
      queue.push(token)
    }
    return { ev, sellers, queue }
  }

  test('выкуп по предложению: один возврат по номиналу, комиссия не берётся повторно', async () => {
    const { ev, sellers, queue } = await setup(1)
    const seller = sellers[0]!
    const id = seller.tickets[0]!.id
    await giveBack(seller.token, id)
    now = START + 30 * MINUTE - 1
    assert.equal(code(await buy(queue[0]!, ev, 2)), 'not_enough_tickets')
    assert.equal((await ticketOf(seller.token, id)).refund, null)
    const order = await buy(queue[0]!, ev)
    assert.equal(order.status, 201)
    assert.equal(order.body.total, 1000)
    assert.deepEqual((await ticketOf(seller.token, id)).refund,
      { amount: 1000, paymentMethod: 'kaspi', createdAt: new Date(now).toISOString() })
    assert.deepEqual((await call('GET', `/events/${ev.id}`, ev.organizer)).body.finance,
      { sales: 51000, refunds: 1000, commission: 500, payout: 49500 })
  })

  test('отклонённые покупки и просмотры не продлевают окно', async () => {
    const { ev, sellers, queue } = await setup(2)
    await giveBack(sellers[0]!.token, sellers[0]!.tickets[0]!.id)
    now = START + 29 * MINUTE
    await buy(queue[1]!, ev)
    await view(ev, queue[0])
    assert.equal((await view(ev, queue[0])).offerExpiresAt, at(30))
    now = START + 45 * MINUTE
    // Окно второго началось в 30:00, а не в момент обращения.
    assert.equal((await view(ev, queue[1])).offerExpiresAt, at(60))
  })

  test('добравший лимит другим типом сразу отдаёт окно следующему', async () => {
    const ev = await newEvent({
      ticketTypes: [{ name: 'A', price: 1000, quantity: 50 }, { name: 'B', price: 1000, quantity: 50 }],
    })
    const sellers = await sellOut(ev)
    const first = await login()
    const second = await login()
    await join(first, ev)
    await join(second, ev)
    await giveBack(sellers[0]!.token, sellers[0]!.tickets[0]!.id)
    now = START + 10 * MINUTE
    assert.equal((await buy(first, { ...ev, typeId: ev.typeId + 1 }, 4)).status, 201)
    assert.equal((await view(ev, second)).offerExpiresAt, at(40))
  })

  test('проход по выставленному билету отменяет предложение без возврата денег', async () => {
    const { ev, sellers, queue } = await setup(1)
    const seller = sellers[0]!
    const id = seller.tickets[0]!.id
    now = ENTRY_OPEN
    // Сессии выданы раньше и ещё действуют.
    await giveBack(seller.token, id)
    const { secret } = (await call('GET', `/tickets/${id}/secret`, seller.token)).body
    assert.equal((await call('POST', `/events/${ev.id}/checkin`, ev.organizer, { ticketId: id, code: totp(secret, now) })).status, 200)
    assert.equal((await view(ev, queue[0])).offerExpiresAt, null)
    assert.equal(code(await buy(queue[0]!, ev)), 'not_enough_tickets')
    assert.equal((await ticketOf(seller.token, id)).refund, null)
  })

  test('двери в другом часовом поясе: граница прохода по моменту времени', async () => {
    const ev = await newEvent({ doorsAt: '2026-12-20T15:00:00Z' }) // 20:00 UTC+5
    const token = await login()
    const id = (await buy(token, ev)).body.tickets[0].id
    const { secret } = (await call('GET', `/tickets/${id}/secret`, token)).body
    const check = () => call('POST', `/events/${ev.id}/checkin`, ev.organizer, { ticketId: id, code: totp(secret, now) })
    now = Date.parse('2026-12-20T13:00:00Z') - 1
    assert.equal(code(await check()), 'entry_not_open')
    now += 1
    assert.equal((await check()).status, 200)
  })

  test('следующий в очереди получает билет раньше посторонних при разном времени выставления', async () => {
      const { ev, sellers } = await setup(2)
      await giveBack(sellers[0]!.token, sellers[0]!.tickets[0]!.id)
      now = START + 10 * MINUTE
      await giveBack(sellers[1]!.token, sellers[1]!.tickets[0]!.id)
      now = START + 30 * MINUTE
      // Второй ещё не видел первый билет, постороннему он доступен быть не должен.
      assert.equal((await view(ev)).available, 0)
    })

  test('билет, открытый всем, не уходит обратно в бронь', async () => {
      const { ev, sellers, queue } = await setup(1)
      await giveBack(sellers[0]!.token, sellers[0]!.tickets[0]!.id)
      now = START + 10 * MINUTE
      // Ждущий один, поэтому второй билет — излишек и открыт всем.
      await giveBack(sellers[1]!.token, sellers[1]!.tickets[0]!.id)
      assert.equal((await view(ev)).available, 1)
      now = START + 30 * MINUTE
      // Ждущий освободился и второй билет не получал, но тот уже открыт.
      assert.equal((await view(ev)).available, 2)
      assert.equal((await view(ev, queue[0])).offerExpiresAt, null)
    })

  test('деньги получает выставивший раньше, какой бы билет ни был предложен', async () => {
    const { ev, sellers, queue } = await setup(2)
    const [a, b] = [sellers[0]!, sellers[1]!]
    await giveBack(a.token, a.tickets[0]!.id)
    now = START + 10 * MINUTE
    await giveBack(b.token, b.tickets[0]!.id)
    // Второму в очереди предложен билет позднего продавца.
    assert.equal((await buy(queue[1]!, ev)).status, 201)
    assert.equal((await ticketOf(a.token, a.tickets[0]!.id)).status, 'returned')
    assert.equal((await ticketOf(b.token, b.tickets[0]!.id)).status, 'listed_for_return')
    // Окно первого сохранилось.
    assert.equal((await view(ev, queue[0])).offerExpiresAt, at(30))
    assert.equal((await view(ev)).available, 0)
    assert.equal((await buy(queue[0]!, ev)).status, 201)
    assert.equal((await ticketOf(b.token, b.tickets[0]!.id)).status, 'returned')
  })

  test('досчитанное сохраняется, даже когда запрос отклонён', async () => {
    const { ev, sellers } = await setup(2)
    const id = sellers[0]!.tickets[0]!.id
    await giveBack(sellers[0]!.token, id)
    now = START + 3 * 60 * MINUTE
    assert.equal(code(await buy(await login(), ev, 4)), 'not_enough_tickets')
    assert.deepEqual(await store.tx((repo) => repo.listReleased(ev.typeId)), [id])
  })

  test('долгий простой с длинной очередью досчитывается быстро', async () => {
    const ev = await newEvent()
    const sellers = await sellOut(ev)
    await store.tx(async (repo) => {
      for (let i = 0; i < 1000; i++) {
        const user = await repo.findOrCreateUser(`+7703${String(i).padStart(7, '0')}`)
        await repo.joinWaitlist(ev.id, ev.typeId, user.id, now)
      }
    })
    for (const seller of sellers.slice(0, 20)) {
      await giveBack(seller.token, seller.tickets[0]!.id)
      now += MINUTE
    }
    now = START + 10 * 24 * 60 * MINUTE
    const began = performance.now()
    assert.equal((await view(ev)).available, 0)
    assert.ok(performance.now() - began < 3000, `${performance.now() - began} мс`)
  })

  test('после начала события нет предложений и доступных возвратов', async () => {
      const { ev, sellers, queue } = await setup(1)
      now = EVENT_START - 5 * MINUTE
      await giveBack(sellers[0]!.token, sellers[0]!.tickets[0]!.id)
      assert.ok(Date.parse((await view(ev, queue[0])).offerExpiresAt) <= EVENT_START, 'окно длиннее продаж')
    })

  test('в момент начала предложения гаснут, возвраты не показываются доступными', async () => {
      const { ev, sellers, queue } = await setup(1)
      now = EVENT_START - 5 * MINUTE
      await giveBack(sellers[0]!.token, sellers[0]!.tickets[0]!.id)
      now = EVENT_START
      assert.equal((await view(ev, queue[0])).offerExpiresAt, null)
      now = EVENT_START + 60 * MINUTE
      assert.equal((await view(ev)).available, 0)
    })

  test('после выхода и повторного входа очередь на новый билет начинается не с вышедшего', async () => {
    const { ev, sellers, queue } = await setup(2)
    await leave(queue[0]!, ev)
    await join(queue[0]!, ev)
    await giveBack(sellers[0]!.token, sellers[0]!.tickets[0]!.id)
    assert.equal((await view(ev, queue[1])).offerExpiresAt, at(30))
    assert.equal((await view(ev, queue[0])).offerExpiresAt, null)
  })
})
