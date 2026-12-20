import errors from '../locales/ru/domain.json'
import type { Day, Kind, Money, State } from '../model'
import { charge, checkedMoney } from './money'

export type HistoryRow =
  | { type: 'payment'; id: string; day: Day; amount: Money }
  | {
      type: 'attended' | 'half'
      id: string
      day: Day
      sessionDay: Day
      kind: Kind
      amount: Money
    }

export interface Report {
  visits: number
  byKind: Record<Kind, number>
  spent: Money
  fees: Money
  payments: Money
  plan: Money
  rows: HistoryRow[]
}

export function history(s: State): HistoryRow[] {
  const rows: HistoryRow[] = s.payments.map((p) => ({
    type: 'payment',
    id: p.id,
    day: p.day,
    amount: checkedMoney(p.amount),
  }))
  for (const session of s.sessions) {
    if (session.status !== 'attended' && session.status !== 'half') continue
    const day = session.status === 'half' ? session.feeDay : session.day
    if (!day) throw new Error(errors.missingFeeDate)
    rows.push({
      type: session.status,
      id: session.id,
      day,
      sessionDay: session.day,
      kind: session.kind,
      amount: -charge(session),
    })
  }
  return rows.sort((a, b) => b.day.localeCompare(a.day))
}

export function report(s: State, month: string): Report {
  const rows = history(s).filter((row) => row.day.slice(0, 7) === month)
  const result: Report = {
    visits: 0,
    byKind: { individual: 0, sparring: 0 },
    spent: 0,
    fees: 0,
    payments: 0,
    plan: 0,
    rows,
  }
  for (const row of rows) {
    if (row.type === 'payment') {
      result.payments = checkedMoney(result.payments + row.amount)
      continue
    }
    result.spent = checkedMoney(result.spent - row.amount)
    if (row.type === 'half') result.fees = checkedMoney(result.fees - row.amount)
    else {
      result.visits++
      result.byKind[row.kind]++
    }
  }
  for (const session of s.sessions) {
    if (session.status === 'plan' && session.day.slice(0, 7) === month) {
      result.plan = checkedMoney(result.plan + checkedMoney(session.price))
    }
  }
  return result
}
