import { type ReactNode, useState } from 'react'
import { charge } from '../ledger/money'
import ui from '../locales/ru/ui.json'
import { type Day, PRICES, type Session, type State } from '../model'
import { addDays, addMonth, weekIndex } from '../schedule/dates'
import { ActionRow } from './ActionRow'
import { DayButton, dayStatuses } from './DayButton'
import { useTapGuard } from './useTapGuard'
import './session.css'
import { DecisionSheet, Sheet } from './DecisionSheet'
import { kindName, statusName } from './Home'
import { dateText, type Notice, useWrite, zl } from './Toast'

export type Dates = { day: Day; today: Day; select: (d: Day) => void }
export function Month({ day, select, today }: Dates) {
  const first = `${day.slice(0, 7)}-01`
  const month = new Date(day).toLocaleDateString('ru-RU', {
    month: 'long',
    timeZone: 'UTC',
  })
  return (
    <div className="line">
      <button
        type="button"
        className="link"
        aria-label={ui.previousMonth}
        onClick={() => select(addDays(first, -1))}
      >
        ‹
      </button>
      <button type="button" onClick={() => select(today)} title={ui.today}>
        <h2>
          {month[0].toUpperCase() + month.slice(1)} {day.slice(0, 4)}
        </h2>
      </button>
      <button
        type="button"
        className="link"
        aria-label={ui.nextMonth}
        onClick={() => select(addMonth(first))}
      >
        ›
      </button>
    </div>
  )
}

type Actions = {
  state: State
  today: Day
  select: Dates['select']
  saved: (n: Notice) => void
}
export function Calendar({
  day,
  today,
  select,
  state,
  saved,
  children,
}: Actions & { day: Day; children: ReactNode }) {
  const first = `${day.slice(0, 7)}-01`
  const count = Number(addDays(addMonth(first), -1).slice(-2))
  const days = Array.from({ length: count }, (_, i) => addDays(first, i))
  const rows = state.sessions.filter((s) => s.day === day)
  const marked = dayStatuses(state.sessions)
  return (
    <>
      <Month {...{ day, today, select }} />
      <div className="days" style={{ marginInline: 0, textAlign: 'center' }}>
        {ui.weekdays.map((d) => (
          <small key={d}>{d}</small>
        ))}
        {days.map((d, i) => (
          <DayButton
            key={d}
            date={d}
            selected={day}
            today={today}
            statuses={marked.get(d)}
            column={i === 0 ? weekIndex(first) + 1 : undefined}
            select={select}
          />
        ))}
      </div>
      {!rows.length && (
        <div className="panel line">
          <b>{dateText(day)}</b>
          <small>{ui.noSessions}</small>
        </div>
      )}
      {rows.map((session) => (
        <section className="panel" key={session.id}>
          <SessionActions {...{ state, today, select, saved, session }} />
        </section>
      ))}
      {children}
    </>
  )
}

type SessionDialog = 'actions' | 'kind' | 'move' | 'cancel' | 'delete'

export function SessionActions({
  session: s,
  state,
  today,
  select,
  saved,
}: Actions & { session: Session }) {
  const [dialog, setDialog] = useState<{
    mode: SessionDialog
    snapshot: State
    session: Session
  }>()
  const { run, error, busy } = useWrite()
  const { cooldown, guard } = useTapGuard()
  const session = dialog?.session ?? s
  const other = session.kind === 'individual' ? 'sparring' : 'individual'
  const planned = session.status === 'plan'
  const canAttend = session.day <= today && session.status !== 'attended'
  const status = planned && session.day < today ? ui.pending : statusName[session.status]

  function open(mode: SessionDialog) {
    setDialog({ mode, session, snapshot: dialog?.snapshot ?? state })
  }

  function close() {
    setDialog(undefined)
  }

  function done(n: Notice) {
    close()
    saved(n)
  }

  function decide(status: 'attended' | 'plan') {
    void run(
      { type: 'decide', sessionId: session.id, today, status },
      dialog?.snapshot.revision ?? state.revision,
      (notice) => {
        guard()
        done(notice)
      },
      status === 'plan' ? ui.restoredToPlan : `${ui.charged} ${zl(session.price)}`,
    )
  }

  return (
    <div className="stack">
      <div>
        <div className="line">
          <h3>{kindName[session.kind]}</h3>
          <b>{zl(planned ? session.price : charge(session))}</b>
        </div>
        <small className="session-date">
          {dateText(session.day, 'short')} {session.day.slice(0, 4)} · {status}
        </small>
      </div>
      <div className="session-tools">
        <button
          type="button"
          className={canAttend ? 'primary' : 'secondary'}
          disabled={busy || cooldown}
          onClick={() => {
            if (canAttend) decide('attended')
            else if (planned) open('move')
            else decide('plan')
          }}
        >
          {canAttend ? ui.status.attended : planned ? ui.move : ui.returnToPlan}
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-label={ui.moreActions}
          disabled={busy}
          className="session-more"
          onClick={() => open('actions')}
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <circle cx="5" cy="12" r="2" />
            <circle cx="12" cy="12" r="2" />
            <circle cx="19" cy="12" r="2" />
          </svg>
        </button>
      </div>
      {dialog?.mode === 'actions' ? (
        <Sheet title={ui.moreActions} onClose={close}>
          <div className="action-list">
            {canAttend && planned && (
              <ActionRow icon="move" onClick={() => open('move')}>
                {ui.move}
              </ActionRow>
            )}
            {canAttend && !planned && (
              <ActionRow
                icon="restore"
                onClick={() => {
                  close()
                  decide('plan')
                }}
              >
                {ui.returnToPlan}
              </ActionRow>
            )}
            <ActionRow icon="kind" onClick={() => open('kind')}>
              {ui.changeKind}
            </ActionRow>
            <ActionRow icon="cancel" onClick={() => open('cancel')}>
              {ui.cancelSession}
            </ActionRow>
            <ActionRow icon="delete" danger onClick={() => open('delete')}>
              {ui.remove}
            </ActionRow>
          </div>
        </Sheet>
      ) : dialog?.mode === 'delete' ? (
        <DeleteSessionSheet
          session={session}
          onClose={close}
          onSaved={done}
          revision={dialog.snapshot.revision}
        />
      ) : dialog?.mode === 'kind' ? (
        <Sheet
          title={ui.changeKind}
          onClose={() => {
            if (!busy) close()
          }}
        >
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() =>
              run(
                { type: 'kind', sessionId: session.id, kind: other },
                dialog.snapshot.revision,
                done,
                ui.kindChanged,
              )
            }
          >
            {kindName[other]} · {zl(PRICES[other])}
          </button>
          {error && <p role="alert">{error}</p>}
        </Sheet>
      ) : (
        dialog && (
          <DecisionSheet
            mode={dialog.mode}
            snapshot={dialog.snapshot}
            id={session.id}
            today={today}
            onSelect={select}
            onClose={close}
            onSaved={saved}
          />
        )
      )}
      {!dialog && error && <p role="alert">{error}</p>}
    </div>
  )
}

function deletionEffect(session: Session) {
  if (session.status === 'plan') {
    return ui.releaseReservation.replace('{amount}', zl(session.price))
  }
  const amount = charge(session)
  return amount ? ui.reverseCharge.replace('{amount}', zl(amount)) : ui.noChargeChange
}

function DeleteSessionSheet({
  session,
  revision,
  onClose,
  onSaved,
}: {
  session: Session
  revision: number
  onClose: () => void
  onSaved: (notice: Notice) => void
}) {
  const { run, busy, error } = useWrite()
  return (
    <Sheet
      title={ui.deleteSessionTitle}
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      <b>
        {kindName[session.kind]} · {dateText(session.day)} {session.day.slice(0, 4)}
      </b>
      <p>{deletionEffect(session)}</p>
      <button
        type="button"
        className="danger"
        disabled={busy}
        onClick={() =>
          run(
            { type: 'deleteSession', sessionId: session.id },
            revision,
            onSaved,
            ui.sessionDeleted,
          )
        }
      >
        {ui.deleteSession}
      </button>
      <button type="button" className="secondary" disabled={busy} onClick={onClose}>
        {ui.back}
      </button>
      {error && <p role="alert">{error}</p>}
    </Sheet>
  )
}
