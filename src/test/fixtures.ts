import { DEFAULT_WEEK, type Kind, PRICES, type Session, type State } from '../model'

export function empty(amount = 0): State {
  return {
    schema: 1,
    revision: 0,
    sessions: [],
    payments: amount ? [{ id: 'payment', day: '2026-12-20', amount, revision: 0 }] : [],
    week: [...DEFAULT_WEEK],
    theme: 'system',
  }
}

function session(id: string, day: string, kind: Kind): Session {
  return {
    id,
    day,
    originDay: day,
    kind,
    price: PRICES[kind],
    status: 'plan',
    source: 'auto',
    edited: false,
    revision: 0,
  }
}

export function sample(): State {
  return {
    ...empty(60000),
    sessions: [
      session('mon', '2026-12-21', 'individual'),
      session('wed', '2026-12-23', 'individual'),
      session('fri', '2026-12-25', 'individual'),
      session('sun', '2026-12-27', 'sparring'),
    ],
  }
}
