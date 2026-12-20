import { type ReactNode, useEffect, useRef, useState } from 'react'
import { useRounds } from '../data/useRounds'
import ui from '../locales/ru/ui.json'
import type { Day, State } from '../model'
import { localToday } from '../schedule/dates'
import { dateText, type Notice, useWrite, zl } from './Toast'

export { useWrite } from './Toast'

export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (dialog.showModal) dialog.showModal()
    else dialog.open = true
    return () => dialog.close?.()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          onClose()
        }
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="stack">
        <div className="line">
          <h2>{title}</h2>
          <button type="button" className="close" aria-label={ui.close} onClick={onClose}>
            ×
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
type Options = {
  id: string
  today?: Day
  mode?: 'skip' | 'move' | 'cancel'
  onClose?: () => void
  onSaved?: (notice: Notice) => void
  onSelect?: (day: Day) => void
  snapshot?: State
}
export function DecisionSheet(props: Options) {
  const live = useRounds()
  const snapshot = props.snapshot ?? live
  return snapshot ? <Choice {...props} snapshot={snapshot} /> : null
}
function Choice({
  snapshot,
  id,
  today = localToday(),
  mode = 'skip',
  onSaved,
  onClose,
  onSelect,
}: Options & { snapshot: State }) {
  const [base] = useState(snapshot)
  const session = base.sessions.find((x) => x.id === id)
  const [to, setTo] = useState('')
  const [hidden, setHidden] = useState(false)
  const { run, busy, error } = useWrite()
  function close() {
    setHidden(true)
    onClose?.()
  }
  function done(notice: Notice) {
    close()
    onSaved?.(notice)
  }
  if (hidden) return null
  if (!session)
    return (
      <Sheet title={ui.missingSession} onClose={close}>
        {ui.checkCalendar}
      </Sheet>
    )
  const fee = zl(session.price / 2)
  const paid = session.status === 'half'
  const move = mode === 'move'
  return (
    <Sheet
      title={move ? ui.moveSession : ui.cancellation}
      onClose={() => {
        if (!busy) close()
      }}
    >
      <p className="muted">
        {dateText(session.day, 'long')} · {zl(session.price)}
      </p>
      {move ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            if (to && to !== session.day)
              void run(
                { type: 'move', sessionId: id, to },
                base.revision,
                (n) => {
                  onSelect?.(to)
                  done(n)
                },
                `${ui.movedTo} ${dateText(to)}`,
              )
          }}
        >
          <label>
            {ui.newDate}
            <input
              type="date"
              required
              min={today}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
          <button
            type="submit"
            className="primary"
            disabled={busy || !to || to === session.day}
          >
            {ui.save}
          </button>
        </form>
      ) : (
        <>
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() =>
              run(
                {
                  type: 'decide',
                  sessionId: id,
                  today,
                  status: mode === 'cancel' ? 'cancelled' : 'missed',
                },
                base.revision,
                done,
                ui.noCharge,
              )
            }
          >
            {ui.noCharge}
          </button>
          <button
            type="button"
            className="secondary"
            disabled={busy || paid}
            onClick={() =>
              run(
                { type: 'decide', sessionId: id, today, status: 'half' },
                base.revision,
                done,
                `${ui.charged} ${fee}`,
              )
            }
          >
            {ui.lateCancellation} {paid ? ui.alreadyCharged : ui.charge} {fee}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Sheet>
  )
}
