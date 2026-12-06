import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { t } from './i18n'
import { Afisha } from './pages/Afisha'
import { Checkout } from './pages/Checkout'
import { EventPage } from './pages/Event'
import { Stub } from './pages/Stub'
import { Tickets } from './pages/Tickets'

const screens = [
  ['/login', t.screens.login],
  ['/login/code', t.screens.loginCode],
  ['/tickets/:id', t.screens.ticket],
  ['/tickets/:id/return', t.screens.returnTicket],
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
      {screens.map(([path, title]) => (
        <Route
          key={path}
          path={path}
          element={
            <Stub
              title={title}
              tabs={path === '/tickets/:id'}
              back={path === '/tickets/:id/return' ? '/tickets' : undefined}
            />
          }
        />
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
