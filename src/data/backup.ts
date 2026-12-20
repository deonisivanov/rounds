import { parseAmount, totals } from '../ledger/money'
import errors from '../locales/ru/domain.json'
import { type Kind, PRICES, type State, type Week } from '../model'
import { validateDay } from '../schedule/dates'
import { replaceState } from './db'

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error(errors.invalidBackup)
}
function fields(value: object, allowed: string) {
  check(value && typeof value === 'object' && !Array.isArray(value))
  const names = allowed.split(' ')
  check(Object.keys(value).every((key) => names.includes(key)))
}
function isKind(x: unknown): x is Kind {
  return x === 'individual' || x === 'sparring'
}

interface Legacy {
  demo: boolean
  days: number[]
  edits: Record<
    string,
    { id: string; d: string; t: number; s: string; origin?: string; auto?: boolean }
  >
  payments: { id: number; amt: number; d: string }[]
}
function migrate(old: Legacy): State {
  fields(old, 'schema demo days edits payments')
  check(old.demo === false && Array.isArray(old.days) && old.days.length === 7)
  check(
    old.edits &&
      typeof old.edits === 'object' &&
      !Array.isArray(old.edits) &&
      Array.isArray(old.payments),
  )
  function kind(t: number) {
    check(t === 0 || t === 1)
    return t === 0 ? 'individual' : 'sparring'
  }
  return {
    schema: 1,
    theme: 'system',
    revision: 0,
    week: [...old.days.slice(1), old.days[0]].map((t) =>
      t === -1 ? null : kind(t),
    ) as Week,
    payments: old.payments.map((p) => {
      fields(p, 'id amt d')
      check(Number.isSafeInteger(p.id) && p.id > 0 && typeof p.amt === 'number')
      return {
        id: String(p.id),
        day: p.d,
        amount: parseAmount(String(p.amt)),
        revision: 0,
      }
    }),
    sessions: Object.entries(old.edits).map(([id, x]) => {
      fields(x, 'id d t s origin auto')
      check(x.id === id && (x.auto === undefined || typeof x.auto === 'boolean'))
      check(x.origin === undefined || typeof x.origin === 'string')
      check(x.s === 'plan' || x.s === 'done' || x.s === 'cancel')
      const type = kind(x.t)
      return {
        id,
        day: x.d,
        originDay: x.origin ?? x.d,
        kind: type,
        price: PRICES[type],
        status: x.s === 'done' ? 'attended' : x.s === 'cancel' ? 'cancelled' : 'plan',
        source: x.auto ? 'auto' : 'manual',
        edited: !x.auto || !!x.origin,
        revision: 0,
      }
    }),
  }
}

export function inspect(raw: string): State {
  const value = JSON.parse(raw)
  const s: State = value?.schema === 'rounds-local-01' ? migrate(value) : value
  fields(s, 'schema revision theme week sessions payments')
  check(s.schema === 1 && Number.isSafeInteger(s.revision) && s.revision >= 0)
  check(['system', 'light', 'dark'].includes(s.theme))
  check(
    Array.isArray(s.week) &&
      s.week.length === 7 &&
      s.week.some(Boolean) &&
      s.week.every((x) => x === null || isKind(x)),
  )
  check(Array.isArray(s.sessions) && Array.isArray(s.payments))
  const ids = new Set<string>()
  const active = new Set<string>()
  function record({ id, day, revision }: { id: string; day: string; revision: number }) {
    check(typeof id === 'string' && id.trim() && !ids.has(id))
    ids.add(id)
    validateDay(day)
    check(Number.isSafeInteger(revision) && revision >= 0 && revision <= s.revision)
  }
  for (const p of s.payments) {
    fields(p, 'id day amount revision')
    record(p)
    check(Number.isSafeInteger(p.amount) && p.amount > 0)
  }
  for (const x of s.sessions) {
    fields(x, 'id day kind price status originDay source edited revision feeDay')
    record(x)
    validateDay(x.originDay)
    check(isKind(x.kind) && x.price === PRICES[x.kind])
    check(typeof x.edited === 'boolean' && (x.source === 'manual' || x.source === 'auto'))
    check(['plan', 'attended', 'missed', 'cancelled', 'half'].includes(x.status))
    if (x.status === 'half') {
      check(x.feeDay !== undefined)
      validateDay(x.feeDay)
    } else check(x.feeDay === undefined)
    if (x.status === 'plan' || x.status === 'attended') {
      check(!active.has(x.day))
      active.add(x.day)
    }
  }
  totals(s)
  return s
}
export function serialize(s: State): string {
  const raw = JSON.stringify(s)
  inspect(raw)
  return raw
}
export async function restore(raw: string, expectedRevision: number): Promise<State> {
  return replaceState(inspect(raw), expectedRevision)
}
