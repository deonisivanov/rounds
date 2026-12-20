import { type ReactNode, useEffect, useState } from 'react'
import { useRounds } from '../data/useRounds'
import { charge, totals } from '../ledger/money'
import ui from '../locales/ru/ui.json'
import type { Day, Session, State } from '../model'
import { addDays, localToday, weekIndex } from '../schedule/dates'
import { pending } from '../schedule/plan'
import { DayButton, dayStatuses } from './DayButton'
import { useTapGuard } from './useTapGuard'
import './home.css'
import { DecisionSheet, Sheet } from './DecisionSheet'
import { dateText, type Notice, Toast, useWrite, zl } from './Toast'

export { dateText, zl } from './Toast'

export const kindName = ui.kind
export const statusName = ui.status
const weekdays = ui.weekdays
const tabs = ['home', 'calendar', 'payments', 'statistics'] as const
export type Tab = (typeof tabs)[number]
const paths = [
  'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',
  'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18',
  'M3 7h17v14H3zM3 7V5l14-3v5m4 6h-6v3h6z',
  'M5 20v-6m7 6V4m7 16V9',
  'M3 6h11m4 0h3M3 12h4m4 0h10M3 18h10m4 0h4M14 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
]
function Icon({ index }: { index: number }) {
  return (
    <svg
      width="24"
      height="24"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
      strokeLinecap="round"
      viewBox="0 0 24 24"
    >
      <path d={paths[index]} />
    </svg>
  )
}

export function useToday() {
  const [day, setDay] = useState(() => localToday())
  useEffect(() => {
    let timer: number
    function refresh() {
      clearTimeout(timer)
      const now = new Date()
      setDay(localToday(now))
      timer = window.setTimeout(
        refresh,
        new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() -
          now.getTime() +
          50,
      )
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('pageshow', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  return day
}

interface ShellProps {
  today: Day
  tab: Tab
  onTab: (tab: Tab) => void
  onSettings: () => void
  children: ReactNode
}
export function Shell({ today, tab, onTab, onSettings, children }: ShellProps) {
  const theme = useRounds()?.theme ?? 'system'
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  return (
    <div className="shell">
      <header className="line top">
        <span className="brand">ROUNDS</span>
        <time dateTime={today}>{dateText(today, 'long')}</time>
        <button type="button" aria-label={ui.settings} onClick={onSettings}>
          <Icon index={4} />
        </button>
      </header>
      <main key={tab}>{children}</main>
      <nav>
        {tabs.map((name, i) => (
          <button
            type="button"
            key={name}
            aria-current={tab === name ? 'page' : undefined}
            onClick={() => onTab(name)}
          >
            <Icon index={i} />
            {ui.tabs[name]}
          </button>
        ))}
      </nav>
    </div>
  )
}

function Chevron() {
  return (
    <svg
      aria-hidden
      className="home-chevron"
      width="12"
      height="16"
      viewBox="0 0 12 16"
      fill="none"
    >
      <path
        d="M3 3l5 5-5 5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  )
}

function Balance({
  state,
  today,
  onPayment,
  open,
}: {
  state: State
  today: Day
  onPayment?: () => void
  open: (day: Day) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const { balance, reserve, free, debt, shortfall } = totals(state)
  const forecast = debt ? ui.totalNeeded : shortfall ? ui.planGap : ui.afterPlan
  const projected = zl(shortfall || free)
  const currentPlan = expanded
    ? state.sessions
        .filter((s) => s.status === 'plan')
        .sort((a, b) => a.day.localeCompare(b.day))
    : []
  const figures = (
    <>
      <span>
        {ui.planCost} {zl(reserve)}
      </span>{' '}
      <span className={shortfall ? 'plan-gap' : 'plan-rest'}>
        {forecast} {projected}
      </span>
    </>
  )
  return (
    <section className="panel money">
      <div className="line">
        <div>
          {ui.trainerBalance}
          <div className="sum">
            {zl(balance).slice(0, -3)} <em>zł</em>
          </div>
        </div>
        <button
          type="button"
          className={state.payments.length ? 'secondary add' : 'primary add'}
          onClick={onPayment}
        >
          <span aria-hidden>＋ </span>
          {ui.topUp}
        </button>
      </div>
      {debt > 0 && (
        <p className="danger">
          {ui.debt} {zl(debt)}
        </p>
      )}
      {reserve > 0 || state.sessions.length > 0 ? (
        <button
          className="reserve"
          type="button"
          aria-haspopup="dialog"
          onClick={() => setExpanded(true)}
        >
          {figures}
          <Chevron />
        </button>
      ) : (
        !debt && <div className="reserve">{figures}</div>
      )}
      {expanded && (
        <Sheet
          title={reserve ? ui.planBreakdown : ui.breakdown}
          onClose={() => setExpanded(false)}
        >
          <div className="plan-totals">
            <div className="line">
              {ui.trainerBalance}
              <b>{zl(balance)}</b>
            </div>
            <div className="line">
              {ui.planCost}
              <b>{zl(reserve)}</b>
            </div>
            <div className={shortfall ? 'line plan-gap' : 'line plan-rest'}>
              {forecast}
              <b>{projected}</b>
            </div>
          </div>
          <div className="plan-ledger">
            {currentPlan.map((s) => (
              <button
                type="button"
                className="row-body"
                key={s.id}
                onClick={() => {
                  setExpanded(false)
                  open(s.day)
                }}
              >
                <span>
                  {kindName[s.kind]}
                  <small>
                    {dateText(s.day, 'short')} {s.day.slice(0, 4)}
                    {s.day < today ? ` · ${ui.pending}` : ''}
                  </small>
                </span>
                <b>{zl(s.price)}</b>
                <Chevron />
              </button>
            ))}
          </div>
          <details open={reserve ? undefined : true}>
            <summary>{ui.breakdown}</summary>
            <p>
              {ui.paymentTotal} {zl(state.payments.reduce((v, p) => v + p.amount, 0))}
            </p>
            <p>
              {ui.expenseTotal} {zl(state.sessions.reduce((v, s) => v + charge(s), 0))}
            </p>
            <p>
              {ui.pendingReserve}{' '}
              {zl(currentPlan.reduce((v, s) => (s.day < today ? v + s.price : v), 0))}
            </p>
            <p>
              {ui.upcomingReserve}{' '}
              {zl(currentPlan.reduce((v, s) => (s.day >= today ? v + s.price : v), 0))}
            </p>
          </details>
        </Sheet>
      )}
    </section>
  )
}

interface HomeProps {
  today: Day
  selectedDay?: Day
  onSelect?: (d: Day) => void
  onOpenDay?: (d: Day) => void
  planner?: ReactNode
  onNotice?: (notice: Notice) => void
  onPlan?: () => void
  onPayment?: () => void
}
export function Home({
  today,
  selectedDay,
  onSelect,
  onOpenDay,
  onPlan,
  onPayment,
  planner,
  onNotice,
}: HomeProps) {
  const state = useRounds()
  const [picked, setPicked] = useState<Day>()
  const day = selectedDay ?? picked ?? today
  const [choice, setChoice] = useState<{
    id: string
    mode: 'skip' | 'move'
    snapshot: State
  }>()
  const [notice, setLocalNotice] = useState<Notice>()
  const setNotice = onNotice ?? setLocalNotice
  const { busy, run, error } = useWrite()
  const { cooldown, guard } = useTapGuard()
  if (!state) return <p role="status">{ui.loading}</p>
  const queue = pending(state, today)
  const first = queue[0]
  const start = addDays(day, -weekIndex(day))
  const days = weekdays.map((_, i) => addDays(start, i))
  const marked = dayStatuses(state.sessions)
  const rows = state.sessions
    .filter((s) => days.includes(s.day) && s.id !== first?.id)
    .sort(
      (a, b) =>
        Number(a.status !== 'plan') - Number(b.status !== 'plan') ||
        a.day.localeCompare(b.day),
    )
  const attend = (s: Session) =>
    run(
      { type: 'decide', sessionId: s.id, status: 'attended', today },
      state.revision,
      (notice) => {
        guard()
        setNotice(notice)
      },
      `${ui.charged} ${zl(s.price)}`,
    )
  function select(d: Day) {
    setPicked(d)
    onSelect?.(d)
  }
  function open(d: Day) {
    select(d)
    onOpenDay?.(d)
  }
  const fresh = !state.sessions.length && !state.payments.length
  return (
    <>
      {first && (
        <section className="panel ask">
          <div className="eyebrow">
            <span>{dateText(first.day, 'short')}</span>
            {queue.length > 1 && (
              <span>
                {ui.more} {queue.length - 1}
              </span>
            )}
          </div>
          <h2>{ui.attendanceQuestion}</h2>
          <p>
            {kindName[first.kind]} · {zl(first.price)} {ui.reserved}
          </p>
          <div className="acts">
            <button
              type="button"
              className="primary"
              disabled={busy || cooldown}
              onClick={() => attend(first)}
            >
              {ui.status.attended}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setChoice({ id: first.id, mode: 'skip', snapshot: state })}
            >
              {ui.status.missed}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setChoice({ id: first.id, mode: 'move', snapshot: state })}
            >
              {ui.move}
            </button>
          </div>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      <Balance state={state} today={today} onPayment={onPayment} open={open} />
      <section className="week">
        <div className="line" style={{ gap: 3 }}>
          <button
            type="button"
            className="link"
            aria-label={ui.previousWeek}
            onClick={() => select(addDays(day, -7))}
          >
            ‹
          </button>
          <button type="button" style={{ fontWeight: 650 }} onClick={() => select(today)}>
            {days.includes(today) ? ui.thisWeek : ui.today}
          </button>
          <small>
            {start.slice(0, 7) === days[6].slice(0, 7)
              ? Number(start.slice(-2))
              : dateText(start)}{' '}
            – {dateText(days[6])}
          </small>
          <button
            type="button"
            className="link"
            aria-label={ui.nextWeek}
            onClick={() => select(addDays(day, 7))}
          >
            ›
          </button>
        </div>
        <div className="days">
          {days.map((d, i) => (
            <DayButton
              key={d}
              date={d}
              selected={day}
              today={today}
              statuses={marked.get(d)}
              weekday={weekdays[i]}
              select={open}
            />
          ))}
        </div>
        {rows.map((s) => {
          const plan = s.status === 'plan'
          const tick = (
            <i aria-hidden>{plan ? '' : s.status === 'attended' ? '✓' : '–'}</i>
          )
          return (
            <div className={`item ${plan ? '' : 'past'}`} key={s.id}>
              {plan && s.day === today ? (
                <button
                  type="button"
                  className="tick"
                  disabled={busy}
                  aria-label={ui.markToday}
                  onClick={() => attend(s)}
                >
                  {tick}
                </button>
              ) : plan ? null : (
                tick
              )}
              <button type="button" className="row-body" onClick={() => open(s.day)}>
                <span>
                  {kindName[s.kind]}
                  <small>
                    {plan
                      ? (s.day === today
                          ? ui.today
                          : s.day < today
                            ? ui.pending
                            : dateText(s.day, 'long').split(',')[0]) +
                        ' · ' +
                        dateText(s.day)
                      : `${dateText(s.day)} · ${statusName[s.status]}`}
                  </small>
                </span>
                <b>{zl(plan ? s.price : charge(s))}</b>
                <Chevron />
              </button>
            </div>
          )
        })}
        {!rows.length && !first && (
          <div className="panel intro">
            <h3>{fresh ? ui.firstSession : ui.emptyWeek}</h3>
            <p>{fresh ? ui.firstSessionHint : ui.emptyWeekHint}</p>
          </div>
        )}
        {planner ?? (
          <button type="button" className="secondary plan-button" onClick={onPlan}>
            {ui.planSessions}
          </button>
        )}
      </section>
      {choice && (
        <DecisionSheet
          {...choice}
          today={today}
          onClose={() => setChoice(undefined)}
          onSelect={select}
          onSaved={setNotice}
        />
      )}
      {notice && (
        <Toast
          key={notice.noticeId}
          {...notice}
          onClose={() =>
            setLocalNotice((current) => (current === notice ? undefined : current))
          }
        />
      )}
    </>
  )
}
