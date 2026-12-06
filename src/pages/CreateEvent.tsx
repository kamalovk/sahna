import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import { claimPoster, eventTypes, today, validateDraft } from '../api/drafts'
import { BackButton } from '../components/BackButton'
import { Button } from '../components/Button'
import { Chip } from '../components/Chip'
import { ImageIcon } from '../components/icons'
import { Input } from '../components/Input'
import { t } from '../i18n'
import { shrinkImage } from '../platform/image'
import styles from './Create.module.css'
import { CreateHeader, Progress } from './CreateParts'
import { useDraft } from './useDraft'
import { useLeftAfterPublish } from './useLeftAfterPublish'

const s = t.create

export function CreateEvent() {
  return useLeftAfterPublish() ? <Navigate to="/" replace /> : <EventForm />
}

function EventForm() {
  const { draft, update, saved } = useDraft()
  const navigate = useNavigate()
  // Сюда возвращает «Опубликовать», если поля не заполнены или дата прошла.
  const [checked, setChecked] = useState<boolean>(useLocation().state?.check === true)
  const [poster, setPoster] = useState<'idle' | 'busy' | 'failed'>('idle')
  const file = useRef<HTMLInputElement>(null)
  const errors = checked ? validateDraft(draft) : {}

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = event.target.files?.[0]
    // Чтобы тот же файл можно было выбрать повторно.
    event.target.value = ''
    if (!chosen) return
    const isCurrent = claimPoster()
    setPoster('busy')
    try {
      const image = await shrinkImage(chosen)
      if (!isCurrent()) return
      update({ poster: image })
      setPoster('idle')
    } catch {
      if (isCurrent()) setPoster('failed')
    }
  }

  const removePoster = () => {
    claimPoster()
    setPoster('idle')
    update({ poster: undefined })
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const invalid = Object.keys(validateDraft(draft))
    setChecked(true)
    if (invalid.length === 0) return void navigate('/create/tickets')
    const first = ['title', 'date', 'time', 'venue'].find((name) => invalid.includes(name))
    event.currentTarget.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus()
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <BackButton className={styles.back} close size={22} />
        <CreateHeader title={t.screens.createEvent} step={1} />
      </header>

      <form className={styles.form} onSubmit={submit} noValidate>
        <div className={styles.content}>
          <Progress step={1} />

          <div className={styles.posterBlock}>
            <button type="button" className={styles.poster} onClick={() => file.current?.click()}>
              {draft.poster ? (
                <>
                  <img src={draft.poster} alt="" />
                  <span className="visually-hidden">{s.replacePoster}</span>
                </>
              ) : (
                <>
                  <ImageIcon size={28} />
                  <span className={styles.strong}>{s.addPoster}</span>
                  <span className={styles.hint}>{s.posterHint}</span>
                </>
              )}
            </button>
            <input
              ref={file}
              type="file"
              accept="image/*"
              aria-label={s.addPoster}
              aria-hidden="true"
              tabIndex={-1}
              className="visually-hidden"
              onChange={onFile}
            />
            {draft.poster && (
              <Button variant="text" size="sm" onClick={removePoster}>
                {s.removePoster}
              </Button>
            )}
            <div role="status">
              {poster === 'busy' && <span className={styles.hint}>{s.posterBusy}</span>}
              {poster === 'failed' && <span className={styles.error}>{s.posterError}</span>}
            </div>
          </div>

          <Input
            label={s.name}
            name="title"
            placeholder={s.namePlaceholder}
            maxLength={80}
            value={draft.title}
            error={errors.title}
            onChange={(event) => update({ title: event.target.value })}
          />

          <div className={styles.group}>
            <span id="event-type" className={styles.label}>
              {s.type}
            </span>
            <div role="group" aria-labelledby="event-type" className={styles.chips}>
              {eventTypes.map((type) => (
                <Chip key={type} selected={draft.type === type} onClick={() => update({ type })}>
                  {s.types[type]}
                </Chip>
              ))}
            </div>
          </div>

          <div className={styles.row}>
            <Input
              label={s.date}
              name="date"
              type="date"
              min={today()}
              value={draft.date}
              data-empty={!draft.date || undefined}
              error={errors.date}
              onChange={(event) => update({ date: event.target.value })}
            />
            <Input
              label={s.time}
              name="time"
              type="time"
              value={draft.time}
              data-empty={!draft.time || undefined}
              error={errors.time}
              onChange={(event) => update({ time: event.target.value })}
            />
          </div>

          <Input
            label={s.venue}
            name="venue"
            placeholder={s.venuePlaceholder}
            maxLength={80}
            value={draft.venue}
            error={errors.venue}
            onChange={(event) => update({ venue: event.target.value })}
          />
        </div>

        <div className={styles.bar}>
          {!saved && (
            <p role="alert" className={styles.error}>
              {s.draftFailed}
            </p>
          )}
          <Button type="submit" block>
            {s.next}
          </Button>
        </div>
      </form>
    </main>
  )
}
