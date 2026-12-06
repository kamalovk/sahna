# Sahna API

Node.js 26, Express, TypeScript, SQLite (`node:sqlite`). TypeScript выполняется Node напрямую, сборки нет.

## Запуск

```sh
cd server
npm install
npm run seed   # демо-события из макетов
npm run dev    # http://127.0.0.1:3000/api
npm test
npm run build  # только проверка типов
```

Переменные: `PORT` (3000), `HOST` (127.0.0.1), `SAHNA_DB` (`server/data/sahna.db`), `SAHNA_COMMISSION_PERCENT` (1), `NODE_ENV`.

SMS — мок: код печатается в консоль только при `NODE_ENV=development` (`npm run dev`). При `npm start` запрос кода отвечает 503, пока не подключён провайдер.

Демо-организатор: `+77000000000` (его события, проверка билетов). Даты демо-событий фиксированы (декабрь 2026); после них афиша пуста. Чтобы пересоздать базу, удалите `server/data/`.

## Соглашения

- JSON, префикс `/api`. Вход: `Authorization: Bearer <token>`, сессия 30 дней.
- Ошибки: `{ "error": { "code": "...", "message": "..." } }`. Чужие билеты, черновики и события отвечают 404.
- Деньги — целые тенге. Даты — ISO 8601 (во входных данных часовой пояс обязателен).

## Эндпоинты

| Метод и путь | Вход | Что делает |
|---|---|---|
| `GET /config` | | `{commissionPercent}` для формы создания события |
| `POST /auth/request-code` | `{phone}` (+7XXXXXXXXXX) | Отправить 6-значный код |
| `POST /auth/verify` | `{phone, code}` | Вход, ответ `{token, user}` |
| `POST /auth/logout` * | | Завершить сессию |
| `GET /me` * | | Профиль |
| `PATCH /me` * | `{locale?, theme?, city?}` | `ru`/`kk`, `system` (Авто)/`light`/`dark`, город (по умолчанию Алматы) |
| `GET /me/tickets` * | | Мои билеты |
| `GET /me/events` * | | Мои события, включая черновики |
| `GET /events?q=&category=&date=` | | Будущие опубликованные; `category`: `music`, `clubs`, `standup`, `theatre`; `date`: `today`, `tomorrow`, `weekend` (сб и вс, UTC+5) |
| `GET /events/:id` | | Событие и типы билетов (`available`, `soldOut`, `onWaitlist` с учётом пользователя) |
| `POST /events` * | см. ниже | Создать черновик или опубликовать |
| `PUT /events/:id` * | см. ниже | Заменить черновик |
| `POST /events/:id/publish` * | | Опубликовать черновик |
| `POST /events/:id/orders` * | `{ticketTypeId, quantity 1–4, paymentMethod: kaspi\|card\|apple_pay}` | Покупка (оплата — мок) |
| `POST /events/:id/waitlist` * | `{ticketTypeId}` | Встать в лист ожидания (если мест нет) |
| `DELETE /events/:id/waitlist/:ticketTypeId` * | | Выйти из листа |
| `GET /tickets/:id` * | | Мой билет |
| `GET /tickets/:id/secret` * | | TOTP: `{secret (base32), period, digits, algorithm}` |
| `POST /tickets/:id/return` * | | Выставить на возврат |
| `POST /events/:id/checkin` * | `{ticketId, code}` | Проход; только организатор события |

\* нужен вход.

Тело события: `title`, `type` (`party`, `concert`, `standup`, `other`), `startsAt`, `venueName`, `ticketTypes[]` (`name`, `price` от 500 с шагом 500, `quantity` от 50 с шагом 50, `limitPerAccount` и `refundAtFaceValue` по умолчанию `true`); необязательные `status` (`draft` по умолчанию, `published`), `category`, `genre`, `poster` (строка: цвет или URL), `doorsAt`, `address`, `ageLimit`, `description`, `organizerName`.

## Правила

- Код из SMS: живёт 5 минут, 5 попыток, повторная отправка через 60 с, не больше 5 кодов в час на номер.
- Лимит на аккаунт: 4 билета на событие (по всем типам), если у покупаемого типа он включён. Остаток и лимит проверяются в одной транзакции с покупкой.
- Возврат: билет выставляется (`listed_for_return`) и остаётся у владельца. Сначала продаются свободные места, затем выставленные билеты. Если есть лист ожидания, выставленные билеты может купить только очередь, по порядку. Покупка гасит старый билет, фиксирует возврат по номиналу тем же способом оплаты и выпускает покупателю билет с новым секретом. После начала события непроданный билет снова `active`.
- TOTP: SHA-1, 6 цифр, 15 с, допуск ±1 интервал.
- Комиссия Sahna: 1% по умолчанию, платит организатор, цена для покупателя не меняется. Сумма (целые тенге, половина вверх) и ставка сохраняются в заказе. Берётся один раз с места: за перепроданный возвращённый билет повторно не начисляется. Организатор видит `finance: {sales, refunds, commission, payout}` в `GET /events/:id` и `GET /me/events`.

## Переход на PostgreSQL

Весь SQL — в `src/db/` (`schema.ts`, `store.ts`), интерфейс уже асинхронный. Нужно заменить реализацию `Store`/`Repo`. Сейчас атомарность даёт очередь транзакций на одном соединении; в PostgreSQL при покупке потребуется `SERIALIZABLE` с повтором или блокировки `SELECT ... FOR UPDATE`.
