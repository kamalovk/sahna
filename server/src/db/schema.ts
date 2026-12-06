// Даты — миллисекунды Unix (в PostgreSQL: BIGINT), деньги — целые тенге.
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL UNIQUE,
  locale TEXT NOT NULL DEFAULT 'ru',
  theme TEXT NOT NULL DEFAULT 'system',
  city TEXT NOT NULL DEFAULT 'Алматы'
);
-- Код привязан к запросу: новый запрос не затирает чужие коды и их попытки.
CREATE TABLE IF NOT EXISTS sms_codes (
  request_id TEXT PRIMARY KEY,
  phone TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL,
  sent_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sms_codes_phone ON sms_codes(phone, sent_at);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS organizers (
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  name TEXT
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  organizer_id INTEGER NOT NULL REFERENCES organizers(user_id),
  title TEXT NOT NULL,
  type TEXT NOT NULL,
  category TEXT,
  genre TEXT,
  poster TEXT,
  starts_at INTEGER NOT NULL,
  doors_at INTEGER,
  venue_name TEXT NOT NULL,
  address TEXT,
  age_limit INTEGER,
  description TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'published')),
  search_text TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ticket_types (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES events(id),
  name TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price > 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  per_person_limit INTEGER,
  refund_at_face_value INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  event_id INTEGER NOT NULL REFERENCES events(id),
  total INTEGER NOT NULL,
  -- комиссия Sahna в тенге (платит организатор) и ставка в сотых долях процента
  commission INTEGER NOT NULL,
  commission_bps INTEGER NOT NULL,
  payment_method TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  idempotency_key TEXT,
  UNIQUE (user_id, idempotency_key)
);
CREATE TABLE IF NOT EXISTS order_lines (
  order_id INTEGER NOT NULL REFERENCES orders(id),
  ticket_type_id INTEGER NOT NULL REFERENCES ticket_types(id),
  quantity INTEGER NOT NULL,
  price INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  ticket_type_id INTEGER NOT NULL REFERENCES ticket_types(id),
  owner_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL,
  price INTEGER NOT NULL,
  secret TEXT NOT NULL,
  listed_at INTEGER,
  used_at INTEGER
);
CREATE INDEX IF NOT EXISTS tickets_type ON tickets(ticket_type_id, status);
CREATE INDEX IF NOT EXISTS tickets_owner ON tickets(owner_id);
CREATE TABLE IF NOT EXISTS refunds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL UNIQUE REFERENCES tickets(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  amount INTEGER NOT NULL,
  payment_method TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
-- Предложения выкупа. ended — окно закрыто (истекло или снято), билет идёт дальше.
CREATE TABLE IF NOT EXISTS offers (
  ticket_id INTEGER NOT NULL REFERENCES tickets(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL,
  ended INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (ticket_id, user_id)
);
-- Выставленные билеты, открытые всем.
CREATE TABLE IF NOT EXISTS released (
  ticket_id INTEGER PRIMARY KEY REFERENCES tickets(id)
);
CREATE TABLE IF NOT EXISTS waitlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES events(id),
  ticket_type_id INTEGER NOT NULL REFERENCES ticket_types(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  UNIQUE (ticket_type_id, user_id)
);
`
