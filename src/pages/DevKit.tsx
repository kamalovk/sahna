import { useState, type ReactNode } from 'react'
import { Button } from '../components/Button'
import { Chip, Tag } from '../components/Chip'
import { EventCard } from '../components/EventCard'
import { SearchIcon } from '../components/icons'
import { Input } from '../components/Input'
import { Logo } from '../components/Logo'
import { Poster } from '../components/Poster'
import { Stepper } from '../components/Stepper'
import { Switch } from '../components/Switch'
import { TabBar } from '../components/TabBar'
import { formatMoney } from '../lib/format'
import { useTheme, type ThemePreference } from '../theme/theme'
import styles from './DevKit.module.css'
import { kit as k } from './devKitStrings'

const themes: Array<[ThemePreference, string]> = [
  ['system', k.themeSystem],
  ['light', k.themeLight],
  ['dark', k.themeDark],
]

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>{title}</h2>
      {children}
    </section>
  )
}

export function DevKit() {
  const [theme, setTheme] = useTheme()
  const [category, setCategory] = useState(0)
  const [refund, setRefund] = useState(true)
  const [limit, setLimit] = useState(false)
  const [count, setCount] = useState(2)
  const [price, setPrice] = useState(6000)

  return (
    <>
      <main className={styles.page}>
        <h1 className={styles.title}>{k.title}</h1>

        <Section title={k.theme}>
          <div className={styles.wrap}>
            {themes.map(([value, label]) => (
              <Chip key={value} selected={theme === value} onClick={() => setTheme(value)}>
                {label}
              </Chip>
            ))}
          </div>
        </Section>

        <Section title="Logo">
          <Logo />
          <Logo size={112} wordmark={false} />
        </Section>

        <Section title="Button">
          <Button block>{k.buy}</Button>
          <Button block disabled>
            {k.disabled}
          </Button>
          <Button variant="secondary" block>
            {k.draft}
          </Button>
          <Button variant="outline" size="md" block>
            {k.transfer}
          </Button>
          <Button variant="text" block>
            {k.keep}
          </Button>
          <div className={styles.wrap}>
            <Button size="sm">{k.open}</Button>
            <Button size="sm" variant="secondary">
              {k.keep}
            </Button>
          </div>
        </Section>

        <Section title="Chip">
          <div className={styles.wrap}>
            {k.categories.map((label, i) => (
              <Chip key={label} selected={category === i} onClick={() => setCategory(i)}>
                {label}
              </Chip>
            ))}
          </div>
          <div className={styles.wrap}>
            <Tag>{k.age}</Tag>
          </div>
        </Section>

        <Section title="Input">
          <Input
            label={k.search}
            hideLabel
            type="search"
            size="search"
            icon={<SearchIcon size={18} />}
            placeholder={k.searchPlaceholder}
          />
          <Input label={k.name} placeholder={k.namePlaceholder} />
          <Input
            label={k.phone}
            type="tel"
            size="lg"
            prefix="+7"
            placeholder={k.phonePlaceholder}
          />
        </Section>

        <Section title="Switch">
          <div>
            <Switch title={k.refund} checked={refund} onChange={setRefund} />
            <Switch title={k.limit} checked={limit} onChange={setLimit} />
          </div>
        </Section>

        <Section title="Stepper">
          <Stepper label={k.tickets} value={count} onChange={setCount} min={1} max={4} />
          <Stepper
            label={k.price}
            variant="amount"
            value={price}
            onChange={setPrice}
            min={500}
            step={500}
            format={formatMoney}
          />
        </Section>

        <Section title="Poster">
          <Poster art="rings" size="hero" />
          <div className={styles.wrap}>
            <Poster art="rings" />
            <Poster art="triangle" />
            <Poster art="circles" />
            <Poster art="rings" size="thumb-sm" />
          </div>
        </Section>

        <Section title="EventCard">
          <EventCard variant="featured" to="/events/1" art="rings" price={6000} {...k.featured} />
          <ul className={styles.list}>
            <li>
              <EventCard to="/events/2" art="triangle" price={2500} {...k.openMic} />
            </li>
            <li>
              <EventCard to="/events/3" art="circles" price={4000} {...k.jazz} />
            </li>
          </ul>
        </Section>
      </main>
      <TabBar />
    </>
  )
}
