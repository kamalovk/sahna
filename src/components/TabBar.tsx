import { NavLink } from 'react-router'
import { t } from '../i18n'
import { cx } from './cx'
import { CalendarIcon, SearchIcon, TicketIcon, UserIcon } from './icons'
import styles from './TabBar.module.css'

// У «Поиска» и «Профиля» в SPEC нет маршрутов, поэтому пока неактивны.
const tabs = [
  { label: t.tabs.events, Icon: CalendarIcon, to: '/' },
  { label: t.tabs.search, Icon: SearchIcon },
  { label: t.tabs.tickets, Icon: TicketIcon, to: '/tickets' },
  { label: t.tabs.profile, Icon: UserIcon },
]

export function TabBar() {
  return (
    <nav className={styles.bar} aria-label={t.tabs.label}>
      {tabs.map(({ label, Icon, to }) =>
        to ? (
          <NavLink
            key={label}
            to={to}
            end={to === '/'}
            className={({ isActive }) => cx(styles.tab, isActive && styles.active)}
          >
            <Icon />
            {label}
          </NavLink>
        ) : (
          <button key={label} type="button" className={styles.tab} disabled>
            <Icon />
            {label}
          </button>
        ),
      )}
    </nav>
  )
}
