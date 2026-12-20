import { useState } from 'react'
import { totals } from '../ledger/money'
import ui from '../locales/ru/ui.json'
import { type Kind, PRICES, type State, type Week } from '../model'
import { type Mode, plan, preview } from '../schedule/plan'
import { ActionIcon } from './ActionRow'
import type { Dates } from './Calendar'
import { Sheet } from './DecisionSheet'
import { kindName } from './Home'
import { quantity } from './Statistics'
import { dateText, type Notice, useWrite, zl } from './Toast'

type Props = Dates & { state: State; saved: (n: Notice) => void }
function estimate(state: State, today: string, mode: Mode) {
  try {
    return preview(state, today, mode)
  } catch {
    return null
  }
}
function span(days: { day: string }[]) {
  return days.length ? `${ui.through} ${dateText(days[days.length - 1].day)}` : ''
}

export function Planner(props: Props) {
  const { state, today, saved, select } = props
  const [dialog, setDialog] = useState<{
    mode: 'week' | 'manual' | 'clear'
    state: State
  }>()
  const { run, error, busy } = useWrite()
  const next = estimate(state, today, 'auto')
  const count = next?.sessions.length ?? 0
  const { shortfall, reserve } = totals(state)
  const current = state.sessions
    .filter((s) => s.status === 'plan')
    .sort((a, b) => a.day.localeCompare(b.day))
  function close() {
    setDialog(undefined)
  }
  function done(n: Notice) {
    close()
    saved(n)
  }
  return (
    <>
      <section className="planner">
        {next && count > 0 && (
          <button
            type="button"
            className="primary plan-button"
            aria-label={ui.planSessions}
            disabled={busy}
            onClick={() =>
              void run(
                { type: 'plan', today, mode: 'auto' },
                state.revision,
                (notice) => {
                  select(next.sessions[0].day)
                  saved(notice)
                },
                `${ui.added} ${quantity(count)}`,
              )
            }
          >
            <span>{ui.planSessions}</span>
            <small>
              {quantity(count)} · {zl(next.cost)} {span(next.sessions)}
            </small>
          </button>
        )}
        <div className="planner-tools">
          <button
            type="button"
            disabled={busy}
            onClick={() => setDialog({ mode: 'manual', state })}
          >
            <ActionIcon name="add" />
            {ui.manualAdd}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setDialog({ mode: 'week', state })}
          >
            <ActionIcon name="schedule" />
            {ui.schedule}
          </button>
        </div>
        {error && <p role="alert">{error}</p>}
        {!next && <p role="alert">{ui.planError}</p>}
        {!current.length &&
          state.payments.length > 0 &&
          !count &&
          next?.nextUnfundedDay && (
            <small>
              {ui.noFunds} {zl(next.shortage)}
            </small>
          )}
        {!!current.length && (
          <div className="plan-summary">
            <details>
              <summary>
                {ui.planSummary} {quantity(current.length)} {span(current)}
              </summary>
              <p>
                {ui.reserveLabel} {zl(reserve)} ·{' '}
                {shortfall ? `${ui.planGap} ${zl(shortfall)}` : ui.planPaid}
              </p>
              {!shortfall && !count && next?.nextUnfundedDay && (
                <small>
                  {ui.onDate} {dateText(next.nextUnfundedDay)} {ui.shortage}{' '}
                  {zl(next.shortage)}
                </small>
              )}
            </details>
            <button
              type="button"
              className="clear-plan"
              aria-label={ui.clearPlan}
              title={ui.clearPlan}
              disabled={busy}
              onClick={() => setDialog({ mode: 'clear', state })}
            >
              <ActionIcon name="delete" />
            </button>
          </div>
        )}
      </section>
      {dialog &&
        (dialog.mode === 'clear' ? (
          <ClearPlan {...props} state={dialog.state} close={close} saved={done} />
        ) : dialog.mode === 'week' ? (
          <Schedule {...props} state={dialog.state} close={close} saved={done} />
        ) : (
          <Manual {...props} state={dialog.state} close={close} saved={done} />
        ))}
    </>
  )
}

function Options() {
  return (
    <>
      {(['individual', 'sparring'] as const).map((k) => (
        <option value={k} key={k}>
          {kindName[k]} · {zl(PRICES[k])}
        </option>
      ))}
    </>
  )
}
type Form = Props & { close: () => void }
function ClearPlan({ state, today, close, saved }: Form) {
  const [includePending, setIncludePending] = useState(false)
  const { run, busy, error } = useWrite()
  const plan = state.sessions.filter((s) => s.status === 'plan')
  const pendingCount = plan.filter((s) => s.day < today).length
  const selected = includePending ? plan : plan.filter((s) => s.day >= today)
  const amount = selected.reduce((sum, s) => sum + s.price, 0)
  const keepsPending = pendingCount > 0 && !includePending

  return (
    <Sheet
      title={ui.clearPlanTitle}
      onClose={() => {
        if (!busy) close()
      }}
    >
      <p>{ui.clearPlanScope}</p>
      {pendingCount > 0 && (
        <label className="pending-option">
          <input
            type="checkbox"
            checked={includePending}
            disabled={busy}
            onChange={(e) => setIncludePending(e.target.checked)}
          />
          {ui.clearPending.replace('{count}', String(pendingCount))}
        </label>
      )}
      <div aria-live="polite">
        <b>
          {ui.clearCount} {quantity(selected.length)}
        </b>
        <p>{ui.releaseReservation.replace('{amount}', zl(amount))}</p>
      </div>
      <small>{ui.clearPlanPreserved}</small>
      <button
        type="button"
        className="danger"
        disabled={busy || !selected.length}
        onClick={() =>
          run(
            { type: 'clearPlan', today, includePending },
            state.revision,
            saved,
            keepsPending ? ui.upcomingCleared : ui.planCleared,
          )
        }
      >
        {ui.confirmClearPlan}
      </button>
      <button type="button" className="secondary" disabled={busy} onClick={close}>
        {ui.back}
      </button>
      {error && <p role="alert">{error}</p>}
    </Sheet>
  )
}

function Manual({ state, day, today, select, close, saved }: Form) {
  const [type, setType] = useState('one')
  const [start, setStart] = useState(day)
  const [count, setCount] = useState('4')
  const [kind, setKind] = useState<Kind>('individual')
  const [attended, setAttended] = useState(false)
  const { run, error, busy } = useWrite()
  const single = type === 'one'
  const mode: Mode =
    type === 'count' ? { start, count: Number(count) } : { start, months: 1 }
  const batch = single ? null : estimate(state, today, mode)
  const cost = single ? PRICES[kind] : (batch?.cost ?? 0)
  const { balance, reserve } = totals(state)
  const remaining = balance - reserve - cost
  const allowShortfall = remaining < 0
  function save() {
    const action = single
      ? {
          type: 'add' as const,
          kind,
          today,
          day: start,
          attended: start <= today && attended,
          allowShortfall,
        }
      : { type: 'plan' as const, today, mode, allowShortfall }
    void run(
      action,
      state.revision,
      (n) => {
        select(batch?.sessions[0]?.day ?? start)
        saved(n)
      },
      single ? ui.sessionAdded : ui.planSaved,
    )
  }
  return (
    <Sheet
      title={ui.addSessions}
      onClose={() => {
        if (!busy) close()
      }}
    >
      <select
        aria-label={ui.addMethod}
        value={type}
        onChange={(e) => {
          setType(e.target.value)
          if (e.target.value !== 'one' && start < today) setStart(today)
        }}
      >
        <option value="one">{ui.singleSession}</option>
        <option value="count">{ui.byCount}</option>
        <option value="month">{ui.byMonth}</option>
      </select>
      <label>
        {single ? ui.sessionDate : ui.startDate}
        <input
          type="date"
          min={single ? undefined : today}
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
      </label>
      {single && (
        <label>
          {ui.kindLabel}
          <select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
            <Options />
          </select>
        </label>
      )}
      {single && start <= today && (
        <label>
          {ui.statusLabel}
          <select
            value={attended ? 'yes' : 'no'}
            onChange={(e) => setAttended(e.target.value === 'yes')}
          >
            <option value="no">{ui.status.plan}</option>
            <option value="yes">{ui.status.attended}</option>
          </select>
        </label>
      )}
      {type === 'count' && (
        <label>
          {ui.count}
          <input
            inputMode="numeric"
            value={count}
            onChange={(e) => setCount(e.target.value)}
          />
        </label>
      )}
      {batch && (
        <p>
          {quantity(batch.sessions.length)} {span(batch.sessions)} · {zl(cost)}
        </p>
      )}
      {!single && !batch && <p role="alert">{ui.invalidBatch}</p>}
      {cost > 0 && (
        <b className={allowShortfall ? 'danger' : ''}>
          {allowShortfall
            ? `${ui.surcharge} ${zl(-remaining)}`
            : `${ui.remaining} ${zl(remaining)}`}
        </b>
      )}
      <button
        type="button"
        className="primary"
        disabled={busy || !start || !cost}
        onClick={save}
      >
        {allowShortfall ? ui.addWithSurcharge : ui.add}
      </button>
      {error && <p role="alert">{error}</p>}
    </Sheet>
  )
}

function Schedule({ state, today, close, saved, select }: Form) {
  const [week, setWeek] = useState(state.week)
  const { run, error, busy } = useWrite()
  const days = ui.weekdays
  const cost = week.reduce((n, k) => n + (k ? PRICES[k] : 0), 0)
  const updated = { ...state, week }
  const next = cost ? estimate(updated, today, 'rebuild') : null
  const forecast = next && totals(plan(updated, today, 'rebuild'))
  return (
    <Sheet
      title={ui.schedule}
      onClose={() => {
        if (!busy) close()
      }}
    >
      {days.map((d, i) => (
        <label style={{ gridTemplateColumns: '34px 1fr', alignItems: 'center' }} key={d}>
          {d}
          <select
            value={week[i] ?? ''}
            onChange={(e) => {
              const copy: Week = [...week]
              copy[i] = (e.target.value || null) as Kind | null
              setWeek(copy)
            }}
          >
            <option value="">{ui.rest}</option>
            <Options />
          </select>
        </label>
      ))}
      <b>
        {ui.perWeek} {quantity(week.filter(Boolean).length)} · {zl(cost)}
      </b>
      {next && forecast ? (
        <div>
          <p>
            {ui.available} {quantity(next.sessions.length)} · {zl(next.cost)}{' '}
            {span(next.sessions)}
          </p>
          <p>
            {forecast.shortfall
              ? `${ui.surcharge} ${zl(forecast.shortfall)}`
              : `${ui.remainder} ${zl(forecast.free)}`}
          </p>
          <small>{ui.scheduleHint}</small>
        </div>
      ) : (
        <p role="alert">{cost ? ui.invalidPlan : ui.selectTrainingDay}</p>
      )}
      <button
        type="button"
        className="primary"
        disabled={!next || busy}
        onClick={() =>
          run(
            { type: 'week', week, today },
            state.revision,
            (n) => {
              if (next?.sessions.length && week !== state.week)
                select(next.sessions[0].day)
              saved(n)
            },
            ui.scheduleSaved,
          )
        }
      >
        {ui.save}
      </button>
      {error && <p role="alert">{error}</p>}
    </Sheet>
  )
}
