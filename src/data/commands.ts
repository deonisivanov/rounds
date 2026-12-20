import { changeKind, decide } from '../ledger/actions'
import { checkedMoney, totals } from '../ledger/money'
import errors from '../locales/ru/domain.json'
import {
  type Day,
  DEFAULT_WEEK,
  type Kind,
  type Money,
  type Payment,
  type Session,
  type State,
  type Status,
  type Theme,
  type Week,
} from '../model'
import { validateDay } from '../schedule/dates'
import { addSession, type Mode, move, plan } from '../schedule/plan'

export const initialState = (): State => ({
  schema: 1,
  revision: 0,
  sessions: [],
  payments: [],
  week: [...DEFAULT_WEEK],
  theme: 'system',
})

export type Action =
  | { type: 'decide'; sessionId: string; status: Status; today: Day }
  | { type: 'kind'; sessionId: string; kind: Kind }
  | { type: 'clearPlan'; today: Day; includePending: boolean }
  | { type: 'deleteSession'; sessionId: string }
  | { type: 'move'; sessionId: string; to: Day }
  | { type: 'plan'; today: Day; mode: Mode; allowShortfall?: boolean }
  | {
      type: 'add'
      day: Day
      kind: Kind
      today: Day
      attended?: boolean
      allowShortfall?: boolean
    }
  | { type: 'week'; week: Week; today: Day }
  | { type: 'theme'; theme: Theme }
  | { type: 'payment'; today: Day; paymentId: string; day: Day; amount: Money }
  | { type: 'deletePayment'; paymentId: string }
  | { type: 'undo'; commandId: string }

export interface Command {
  id: string
  expectedRevision: number
  action: Action
}
export type Undo = { before: Session; revision: number; deletedIndex?: number }
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export function nextRevision(s: State): number {
  const revision = s.revision + 1
  if (!Number.isSafeInteger(revision)) throw new Error(errors.revisionLimit)
  return revision
}

export function applyAction(s: State, action: Exclude<Action, { type: 'undo' }>): State {
  let next: State
  switch (action.type) {
    case 'decide':
      next = decide(s, action.sessionId, action.status, validateDay(action.today))
      break
    case 'kind':
      next = changeKind(s, action.sessionId, action.kind)
      break
    case 'clearPlan': {
      const today = validateDay(action.today)
      const sessions = s.sessions.filter(
        (session) =>
          session.status !== 'plan' || (session.day < today && !action.includePending),
      )
      if (sessions.length === s.sessions.length) return s
      next = { ...s, sessions }
      break
    }
    case 'deleteSession': {
      const sessions = s.sessions.filter((x) => x.id !== action.sessionId)
      if (sessions.length === s.sessions.length) throw new Error(errors.sessionNotFound)
      next = { ...s, sessions }
      break
    }
    case 'move':
      next = move(s, action.sessionId, validateDay(action.to))
      break
    case 'plan':
      next = plan(s, validateDay(action.today), action.mode)
      if (
        typeof action.mode === 'object' &&
        !action.allowShortfall &&
        totals(next).shortfall > totals(s).shortfall
      )
        throw new Error(errors.confirmShortfall)
      break
    case 'add': {
      validateDay(action.today)
      next = addSession(s, action.day, action.kind)
      if (action.attended) {
        const added = next.sessions.find(
          (x) => !s.sessions.some((old) => old.id === x.id),
        )
        if (!added) throw new Error(errors.sessionNotFound)
        next = decide(next, added.id, 'attended', action.today)
      }
      if (!action.allowShortfall && totals(next).shortfall > totals(s).shortfall)
        throw new Error(errors.confirmShortfall)
      break
    }
    case 'week':
      validateDay(action.today)
      if (
        action.week.length !== 7 ||
        !action.week.some(Boolean) ||
        action.week.some((x) => x !== null && x !== 'individual' && x !== 'sparring')
      )
        throw new Error(errors.invalidSchedule)
      if (same(s.week, action.week)) return s
      next = plan({ ...s, week: [...action.week] }, action.today, 'rebuild')
      break
    case 'theme':
      if (!['system', 'light', 'dark'].includes(action.theme))
        throw new Error(errors.invalidTheme)
      if (s.theme === action.theme) return s
      next = { ...s, theme: action.theme }
      break
    case 'payment': {
      if (validateDay(action.day) > validateDay(action.today))
        throw new Error(errors.futurePayment)
      if (
        checkedMoney(action.amount) <= 0 ||
        !action.paymentId ||
        s.sessions.some((x) => x.id === action.paymentId)
      )
        throw new Error(errors.invalidPayment)
      const previous = s.payments.find((x) => x.id === action.paymentId)
      if (previous?.amount === action.amount && previous.day === action.day) return s
      const payment: Payment = {
        id: action.paymentId,
        day: action.day,
        amount: action.amount,
        revision: nextRevision(s),
      }
      next = {
        ...s,
        payments: previous
          ? s.payments.map((x) => (x.id === payment.id ? payment : x))
          : [...s.payments, payment],
      }
      break
    }
    case 'deletePayment':
      if (!s.payments.some((x) => x.id === action.paymentId))
        throw new Error(errors.paymentNotFound)
      next = { ...s, payments: s.payments.filter((x) => x.id !== action.paymentId) }
      break
  }
  if (next === s || same(s, next)) return s
  const revision = nextRevision(s)
  const previousSessions = new Map(s.sessions.map((x) => [x.id, x]))
  const sessions = next.sessions.map((x) => {
    const old = previousSessions.get(x.id)
    return same(x, old) ? x : { ...x, revision }
  })
  next = { ...next, revision, sessions }
  totals(next)
  return next
}

export function undoSession(s: State, undo: Undo): State {
  if (undo.deletedIndex !== undefined) {
    // Deletions leave no session revision to compare, so require an unchanged snapshot.
    if (s.revision !== undo.revision) throw new Error(errors.sessionChanged)
    const revision = nextRevision(s)
    const sessions = [...s.sessions]
    sessions.splice(undo.deletedIndex, 0, { ...undo.before, revision })
    const next = { ...s, sessions, revision }
    totals(next)
    return next
  }
  const current = s.sessions.find((x) => x.id === undo.before.id)
  if (current?.revision !== undo.revision) throw new Error(errors.sessionChanged)
  const before = undo.before
  if (
    (before.status === 'plan' || before.status === 'attended') &&
    s.sessions.some(
      (x) =>
        x.id !== before.id &&
        x.day === before.day &&
        (x.status === 'plan' || x.status === 'attended'),
    )
  )
    throw new Error(errors.dayOccupied)
  const revision = nextRevision(s)
  const next = {
    ...s,
    revision,
    sessions: s.sessions.map((x) => (x.id === before.id ? { ...before, revision } : x)),
  }
  totals(next)
  return next
}
