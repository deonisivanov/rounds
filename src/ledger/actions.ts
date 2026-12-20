import errors from '../locales/ru/domain.json'
import {
  type Day,
  type Kind,
  PRICES,
  type Session,
  type State,
  type Status,
} from '../model'

function find(s: State, id: string): Session {
  const session = s.sessions.find((session) => session.id === id)
  if (!session) throw new Error(errors.sessionNotFound)
  return session
}

function replace(s: State, session: Session): State {
  return {
    ...s,
    revision: s.revision + 1,
    sessions: s.sessions.map((old) =>
      old.id === session.id
        ? { ...session, edited: true, revision: old.revision + 1 }
        : old,
    ),
  }
}

export function decide(s: State, id: string, status: Status, today: Day): State {
  const session = find(s, id)
  if (session.status === status) return s
  if (status === 'attended' && session.day > today) throw new Error(errors.futureSession)
  if (
    (status === 'plan' || status === 'attended') &&
    s.sessions.some(
      (other) =>
        other.id !== id &&
        other.day === session.day &&
        (other.status === 'plan' || other.status === 'attended'),
    )
  )
    throw new Error(errors.dayOccupied)
  const updated = { ...session, status }
  delete updated.feeDay
  if (status === 'half') updated.feeDay = today
  return replace(s, updated)
}

export function changeKind(s: State, id: string, kind: Kind): State {
  const session = find(s, id)
  if (session.kind === kind) return s
  return replace(s, { ...session, kind, price: PRICES[kind] })
}
