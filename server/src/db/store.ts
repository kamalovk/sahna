// Единственное место с SQL. Методы асинхронные, чтобы замена на PostgreSQL не меняла сервисы.
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import type { Category, EventFields, EventRecord, EventStatus, PaymentMethod, Ticket, TicketType, TicketTypeFields, User } from '../types.ts'
import { SCHEMA } from './schema.ts'

export interface SmsCode {
  phone: string
  codeHash: string
  expiresAt: number
  attempts: number
  sentAt: number
  windowStart: number
  sentCount: number
}

const EVENT_COLUMNS = `e.id, e.organizer_id AS "organizerUserId", e.title, e.type, e.category, e.genre, e.poster,
  e.starts_at AS "startsAt", e.doors_at AS "doorsAt", e.venue_name AS "venueName", e.address,
  e.age_limit AS "ageLimit", e.description, e.status`

const TICKET_SELECT = `SELECT t.id, t.order_id AS "orderId", tt.event_id AS "eventId", t.ticket_type_id AS "ticketTypeId",
  tt.name AS "typeName", t.owner_id AS "ownerId", t.status, t.price, t.secret,
  tt.refund_at_face_value AS "refundAtFaceValue"
  FROM tickets t JOIN ticket_types tt ON tt.id = t.ticket_type_id`

const searchText = (e: EventFields) => `${e.title} ${e.venueName} ${e.genre ?? ''}`.toLocaleLowerCase('ru')

const eventValues = (e: EventFields) => [
  e.title, e.type, e.category, e.genre, e.poster, e.startsAt, e.doorsAt,
  e.venueName, e.address, e.ageLimit, e.description, searchText(e),
]

function createRepo(db: DatabaseSync) {
  const all = <T>(sql: string, ...params: SQLInputValue[]) =>
    db.prepare(sql).all(...params).map((row) => ({ ...row }) as T)
  const get = <T>(sql: string, ...params: SQLInputValue[]) => all<T>(sql, ...params)[0]
  const run = (sql: string, ...params: SQLInputValue[]) => db.prepare(sql).run(...params)
  const insert = (sql: string, ...params: SQLInputValue[]) => Number(run(sql, ...params).lastInsertRowid)
  const bool = <T extends { refundAtFaceValue: boolean }>(row: T): T => ({ ...row, refundAtFaceValue: !!row.refundAtFaceValue })

  return {
    // Вход и пользователи
    async getSmsCode(phone: string) {
      return get<SmsCode>(`SELECT phone, code_hash AS "codeHash", expires_at AS "expiresAt", attempts,
        sent_at AS "sentAt", window_start AS "windowStart", sent_count AS "sentCount" FROM sms_codes WHERE phone = ?`, phone)
    },
    async saveSmsCode(c: SmsCode) {
      run(`INSERT INTO sms_codes (phone, code_hash, expires_at, attempts, sent_at, window_start, sent_count)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (phone) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at,
        attempts = excluded.attempts, sent_at = excluded.sent_at, window_start = excluded.window_start,
        sent_count = excluded.sent_count`,
        c.phone, c.codeHash, c.expiresAt, c.attempts, c.sentAt, c.windowStart, c.sentCount)
    },
    async findOrCreateUser(phone: string) {
      run('INSERT INTO users (phone) VALUES (?) ON CONFLICT (phone) DO NOTHING', phone)
      return get<User>('SELECT id, phone, locale, theme, city FROM users WHERE phone = ?', phone)!
    },
    async updateUser(user: User) {
      run('UPDATE users SET locale = ?, theme = ?, city = ? WHERE id = ?', user.locale, user.theme, user.city, user.id)
    },
    async createSession(tokenHash: string, userId: number, expiresAt: number) {
      run('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)', tokenHash, userId, expiresAt)
    },
    async getSessionUser(tokenHash: string, now: number) {
      return get<User>(`SELECT u.id, u.phone, u.locale, u.theme, u.city FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = ? AND s.expires_at > ?`, tokenHash, now)
    },
    async deleteSession(tokenHash: string) {
      run('DELETE FROM sessions WHERE token_hash = ?', tokenHash)
    },

    // События
    async ensureOrganizer(userId: number, name: string | null) {
      run(`INSERT INTO organizers (user_id, name) VALUES (?, ?)
        ON CONFLICT (user_id) DO UPDATE SET name = COALESCE(excluded.name, organizers.name)`, userId, name)
    },
    async createEvent(organizerId: number, e: EventFields, status: EventStatus) {
      return insert(`INSERT INTO events (title, type, category, genre, poster, starts_at, doors_at, venue_name,
        address, age_limit, description, search_text, organizer_id, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, ...eventValues(e), organizerId, status)
    },
    async updateEvent(id: number, e: EventFields, status: EventStatus) {
      run(`UPDATE events SET title = ?, type = ?, category = ?, genre = ?, poster = ?, starts_at = ?, doors_at = ?,
        venue_name = ?, address = ?, age_limit = ?, description = ?, search_text = ?, status = ? WHERE id = ?`,
        ...eventValues(e), status, id)
    },
    async setEventStatus(id: number, status: EventStatus) {
      run('UPDATE events SET status = ? WHERE id = ?', status, id)
    },
    async getEvent(id: number) {
      return get<EventRecord>(`SELECT ${EVENT_COLUMNS} FROM events e WHERE e.id = ?`, id)
    },
    async listPublished(
      now: number,
      query: string | null,
      category: Category | null,
      range: { from: number; to: number } | null,
    ) {
      const pattern = query ? `%${query.toLocaleLowerCase('ru').replace(/[\\%_]/g, '\\$&')}%` : null
      return all<EventRecord & { minPrice: number }>(`SELECT ${EVENT_COLUMNS},
        (SELECT MIN(price) FROM ticket_types WHERE event_id = e.id) AS "minPrice"
        FROM events e WHERE e.status = 'published' AND e.starts_at > ?
        ${pattern ? `AND e.search_text LIKE ? ESCAPE '\\'` : ''}
        ${category ? 'AND e.category = ?' : ''}
        ${range ? 'AND e.starts_at >= ? AND e.starts_at < ?' : ''}
        ORDER BY e.starts_at, e.id`,
        now, ...(pattern ? [pattern] : []), ...(category ? [category] : []), ...(range ? [range.from, range.to] : []))
    },
    async listByOrganizer(userId: number) {
      return all<EventRecord>(`SELECT ${EVENT_COLUMNS} FROM events e WHERE e.organizer_id = ? ORDER BY e.starts_at, e.id`, userId)
    },
    async replaceTicketTypes(eventId: number, types: TicketTypeFields[]) {
      // Только для черновиков: у них нет проданных билетов.
      run('DELETE FROM ticket_types WHERE event_id = ?', eventId)
      for (const t of types) {
        run(`INSERT INTO ticket_types (event_id, name, price, quantity, per_person_limit, refund_at_face_value)
          VALUES (?, ?, ?, ?, ?, ?)`, eventId, t.name, t.price, t.quantity, t.perPersonLimit, Number(t.refundAtFaceValue))
      }
    },
    async listTicketTypes(eventId: number) {
      return all<TicketType>(`SELECT id, event_id AS "eventId", name, price, quantity,
        per_person_limit AS "perPersonLimit", refund_at_face_value AS "refundAtFaceValue"
        FROM ticket_types WHERE event_id = ? ORDER BY id`, eventId).map(bool)
    },

    // Билеты и заказы
    /** Занятые места: все билеты, кроме возвращённых (и переданных, вместо них выпускается новый). */
    async countIssued(ticketTypeId: number) {
      return get<{ n: number }>(`SELECT COUNT(*) AS n FROM tickets
        WHERE ticket_type_id = ? AND status NOT IN ('returned', 'transferred')`, ticketTypeId)!.n
    },
    async countHeld(userId: number, eventId: number) {
      return get<{ n: number }>(`SELECT COUNT(*) AS n FROM tickets t JOIN ticket_types tt ON tt.id = t.ticket_type_id
        WHERE t.owner_id = ? AND tt.event_id = ? AND t.status NOT IN ('returned', 'transferred')`, userId, eventId)!.n
    },
    /** Выставленные на возврат чужие билеты, самые ранние первыми. */
    async listForResale(ticketTypeId: number, exceptUserId: number) {
      return all<Ticket>(`${TICKET_SELECT} WHERE t.ticket_type_id = ? AND t.status = 'listed_for_return'
        AND t.owner_id <> ? ORDER BY t.listed_at, t.id`, ticketTypeId, exceptUserId).map(bool)
    },
    async createOrder(order: {
      userId: number
      eventId: number
      total: number
      commission: number
      commissionBps: number
      method: PaymentMethod
      now: number
    }) {
      return insert(`INSERT INTO orders (user_id, event_id, total, commission, commission_bps, payment_method, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'paid', ?)`,
        order.userId, order.eventId, order.total, order.commission, order.commissionBps, order.method, order.now)
    },
    async eventFinance(eventId: number) {
      return get<{ sales: number; refunds: number; commission: number }>(`SELECT
        COALESCE(SUM(total), 0) AS sales,
        (SELECT COALESCE(SUM(r.amount), 0) FROM refunds r JOIN tickets t ON t.id = r.ticket_id
          JOIN ticket_types tt ON tt.id = t.ticket_type_id WHERE tt.event_id = ?) AS refunds,
        COALESCE(SUM(commission), 0) AS commission
        FROM orders WHERE event_id = ?`, eventId, eventId)!
    },
    async addOrderLine(orderId: number, ticketTypeId: number, quantity: number, price: number) {
      run('INSERT INTO order_lines (order_id, ticket_type_id, quantity, price) VALUES (?, ?, ?, ?)',
        orderId, ticketTypeId, quantity, price)
    },
    async createTicket(orderId: number, ticketTypeId: number, ownerId: number, price: number, secret: string) {
      return insert(`INSERT INTO tickets (order_id, ticket_type_id, owner_id, status, price, secret)
        VALUES (?, ?, ?, 'active', ?, ?)`, orderId, ticketTypeId, ownerId, price, secret)
    },
    async getTicket(id: number) {
      const row = get<Ticket>(`${TICKET_SELECT} WHERE t.id = ?`, id)
      return row && bool(row)
    },
    async listTicketsByOwner(userId: number) {
      return all<Ticket>(`${TICKET_SELECT} WHERE t.owner_id = ? ORDER BY t.id`, userId).map(bool)
    },
    async markListed(ticketId: number, now: number) {
      run(`UPDATE tickets SET status = 'listed_for_return', listed_at = ? WHERE id = ?`, now, ticketId)
    },
    async markUsed(ticketId: number, now: number) {
      run(`UPDATE tickets SET status = 'used', used_at = ? WHERE id = ?`, now, ticketId)
    },
    /** Билет купил следующий: старый гасится, деньги возвращаются тем же способом оплаты. */
    async refundTicket(ticket: Ticket, now: number) {
      run(`UPDATE tickets SET status = 'returned' WHERE id = ?`, ticket.id)
      run(`INSERT INTO refunds (ticket_id, user_id, amount, payment_method, created_at)
        SELECT ?, ?, ?, payment_method, ? FROM orders WHERE id = ?`,
        ticket.id, ticket.ownerId, ticket.price, now, ticket.orderId)
    },
    async getRefund(ticketId: number) {
      return get<{ amount: number; paymentMethod: PaymentMethod; createdAt: number }>(
        `SELECT amount, payment_method AS "paymentMethod", created_at AS "createdAt" FROM refunds WHERE ticket_id = ?`, ticketId)
    },

    // Лист ожидания
    async joinWaitlist(eventId: number, ticketTypeId: number, userId: number, now: number) {
      run(`INSERT INTO waitlist (event_id, ticket_type_id, user_id, created_at) VALUES (?, ?, ?, ?)
        ON CONFLICT (ticket_type_id, user_id) DO NOTHING`, eventId, ticketTypeId, userId, now)
    },
    async leaveWaitlist(ticketTypeId: number, userId: number) {
      run('DELETE FROM waitlist WHERE ticket_type_id = ? AND user_id = ?', ticketTypeId, userId)
    },
    /** id пользователей в порядке очереди. */
    async listWaitlist(ticketTypeId: number) {
      return all<{ userId: number }>('SELECT user_id AS "userId" FROM waitlist WHERE ticket_type_id = ? ORDER BY id', ticketTypeId)
        .map((row) => row.userId)
    },
  }
}

export type Repo = ReturnType<typeof createRepo>

export interface Store {
  /** Все обращения к базе идут транзакциями: либо всё, либо ничего. */
  tx<T>(work: (repo: Repo) => Promise<T>): Promise<T>
  close(): void
}

export function openStore(path: string): Store {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;')
  db.exec(SCHEMA)
  const repo = createRepo(db)
  // Соединение одно, поэтому транзакции выполняются строго по очереди.
  let queue: Promise<unknown> = Promise.resolve()

  return {
    tx(work) {
      const result = queue.then(async () => {
        db.exec('BEGIN IMMEDIATE')
        try {
          const value = await work(repo)
          db.exec('COMMIT')
          return value
        } catch (error) {
          db.exec('ROLLBACK')
          throw error
        }
      })
      queue = result.catch(() => {})
      return result
    },
    close: () => db.close(),
  }
}
