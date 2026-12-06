import { NavLink, useLocation } from 'react-router'
import { t } from '../i18n'
import { cx } from './cx'
import { CalendarIcon, SearchIcon, TicketIcon, UserIcon } from './icons'
import styles from './TabBar.module.css'

const tabs = [
  { label: t.tabs.events, Icon: CalendarIcon, to: '/' },
  { label: t.tabs.search, Icon: SearchIcon, to: '/search' },
  { label: t.tabs.tickets, Icon: TicketIcon, to: '/tickets' },
  { label: t.tabs.profile, Icon: UserIcon, to: '/profile' },
]

export function TabBar() {
  const { pathname, key: entry } = useLocation()
  return (
    <nav className={styles.bar} aria-label={t.tabs.label}>
      {tabs.map(({ label, Icon, to }) => (
        <NavLink
          key={to}
          to={to}
          end={to === '/'}
          // Повторное нажатие открытой вкладки не плодит записи в истории и сбрасывает экран.
          replace={pathname === to}
          state={pathname === to ? { reset: entry } : undefined}
          className={({ isActive }) => cx(styles.tab, isActive && styles.active)}
        >
          <Icon />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
