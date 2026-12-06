import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { t } from './i18n'
import { Afisha } from './pages/Afisha'
import { Checkout } from './pages/Checkout'
import { EventPage } from './pages/Event'
import { ReturnTicket } from './pages/ReturnTicket'
import { Stub } from './pages/Stub'
import { TicketPage } from './pages/Ticket'
import { Tickets } from './pages/Tickets'

const screens = [
  ['/login', t.screens.login],
  ['/login/code', t.screens.loginCode],
  ['/create', t.screens.createEvent],
  ['/create/tickets', t.screens.createTickets],
] as const

// Только в разработке: в продакшен-сборку страница не попадает.
const DevKit = import.meta.env.DEV
  ? lazy(() => import('./pages/DevKit').then((m) => ({ default: m.DevKit })))
  : null

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Afisha />} />
      <Route path="/events/:id" element={<EventPage />} />
      <Route path="/events/:id/checkout" element={<Checkout />} />
      <Route path="/tickets" element={<Tickets />} />
      <Route path="/tickets/:id" element={<TicketPage />} />
      <Route path="/tickets/:id/return" element={<ReturnTicket />} />
      {screens.map(([path, title]) => (
        <Route key={path} path={path} element={<Stub title={title} />} />
      ))}
      {DevKit && (
        <Route
          path="/dev/kit"
          element={
            <Suspense>
              <DevKit />
            </Suspense>
          }
        />
      )}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
