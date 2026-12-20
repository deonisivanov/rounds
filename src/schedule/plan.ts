import { checkedMoney, totals } from '../ledger/money'
import errors from '../locales/ru/domain.json'
import {
  type Day,
  type Kind,
  type Money,
  PRICES,
  type Session,
  type State,
} from '../model'
import { addDays, addMonth, validateDay, weekIndex } from './dates'

export type Mode =
  'auto' | 'rebuild' | { start: Day; count: number } | { start: Day; months: 1 }
export interface Preview {
  sessions: Session[]
  nextUnfundedDay: Day | null
  shortage: Money
  cost: Money
}
const MAX_SESSIONS = 100_000

function active(session: Session): boolean {
  return session.status === 'plan' || session.status === 'attended'
}

export function pending(s: State, today: Day): Session[] {
  validateDay(today)
  return s.sessions
    .filter((session) => session.status === 'plan' && session.day < today)
    .sort((a, b) => a.day.localeCompare(b.day))
}

function retained(s: State, today: Day, mode: Mode): Session[] {
  if (mode !== 'rebuild') return s.sessions
  return s.sessions.filter(
    (session) =>
      session.status !== 'plan' ||
      session.day < today ||
      session.source !== 'auto' ||
      session.edited ||
      session.originDay !== session.day,
  )
}

function proposedSession(
  day: Day,
  kind: Kind,
  source: Session['source'],
  ids: Set<string>,
): Session {
  const base = `${source}-${day}`
  let id = base
  let suffix = 1
  while (ids.has(id)) id = `${base}-${suffix++}`
  ids.add(id)
  return {
    id,
    day,
    originDay: day,
    kind,
    price: PRICES[kind],
    source,
    edited: false,
    status: 'plan',
    revision: 0,
  }
}

export function preview(s: State, today: Day, mode: Mode): Preview {
  validateDay(today)
  const manual = typeof mode === 'object'
  const start = manual ? validateDay(mode.start) : today
  if (manual && start < today) throw new Error(errors.startInPast)
  const count = manual && 'count' in mode ? mode.count : Infinity
  if (
    manual &&
    'count' in mode &&
    (!Number.isSafeInteger(count) || count < 1 || count > MAX_SESSIONS)
  )
    throw new Error(errors.invalidSessionCount)
  const end = manual && 'months' in mode ? addMonth(start) : null
  const existing = retained(s, today, mode)
  const t = totals({ ...s, sessions: existing })
  const available = checkedMoney(t.balance - t.reserve)
  const result: Preview = { sessions: [], nextUnfundedDay: null, shortage: 0, cost: 0 }
  if (!s.week.some(Boolean)) return result
  const blocked = new Set(existing.flatMap((session) => [session.day, session.originDay]))
  const ids = new Set([
    ...existing.map((session) => session.id),
    ...s.payments.map((payment) => payment.id),
  ])
  for (let day = start; !end || day < end; day = addDays(day, 1)) {
    const kind = s.week[weekIndex(day)]
    if (!kind || blocked.has(day)) continue
    const cost = checkedMoney(result.cost + PRICES[kind])
    if (cost > available && !result.nextUnfundedDay) {
      result.nextUnfundedDay = day
      result.shortage = checkedMoney(cost - available)
      if (!manual) break
    }
    if (result.sessions.length >= MAX_SESSIONS) throw new Error(errors.tooManySessions)
    result.sessions.push(proposedSession(day, kind, manual ? 'manual' : 'auto', ids))
    result.cost = cost
    if (result.sessions.length === count) break
  }
  if (manual) result.shortage = Math.max(0, checkedMoney(result.cost - available))
  return result
}

export function plan(s: State, today: Day, mode: Mode): State {
  const proposed = preview(s, today, mode)
  const existing = retained(s, today, mode)
  if (existing.length === s.sessions.length && !proposed.sessions.length) return s
  const sessions = [...existing, ...proposed.sessions].sort((a, b) =>
    a.day.localeCompare(b.day),
  )
  if (JSON.stringify(sessions) === JSON.stringify(s.sessions)) return s
  return { ...s, sessions, revision: s.revision + 1 }
}

export function move(s: State, id: string, to: Day): State {
  validateDay(to)
  const session = s.sessions.find((x) => x.id === id)
  if (session?.status !== 'plan') throw new Error(errors.onlyPlannedMovable)
  if (session.day === to) return s
  if (s.sessions.some((x) => x.id !== id && x.day === to && active(x)))
    throw new Error(errors.dayOccupied)
  return {
    ...s,
    revision: s.revision + 1,
    sessions: s.sessions.map((x) =>
      x.id === id ? { ...x, day: to, edited: true, revision: x.revision + 1 } : x,
    ),
  }
}

export function addSession(s: State, day: Day, kind: Kind): State {
  validateDay(day)
  if (s.sessions.some((x) => x.day === day && active(x)))
    throw new Error(errors.dayOccupied)
  const session = proposedSession(
    day,
    kind,
    'manual',
    new Set([...s.sessions.map((x) => x.id), ...s.payments.map((x) => x.id)]),
  )
  return {
    ...s,
    revision: s.revision + 1,
    sessions: [...s.sessions, session].sort((a, b) => a.day.localeCompare(b.day)),
  }
}
