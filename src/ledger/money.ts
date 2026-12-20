import errors from '../locales/ru/domain.json'
import type { Money, Session, State } from '../model'

export function checkedMoney(value: number): Money {
  if (!Number.isSafeInteger(value)) throw new RangeError(errors.amountOutOfRange)
  return value
}

export function parseAmount(text: string): Money {
  const match = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(text.trim())
  if (!match) throw new Error(errors.positiveAmount)
  const amount = checkedMoney(Number(match[1] + (match[2] ?? '').padEnd(2, '0')))
  if (amount <= 0) throw new Error(errors.positiveAmount)
  return amount
}

export function charge(session: Session): Money {
  const price = checkedMoney(session.price)
  if (session.status === 'attended') return price
  if (session.status === 'half') return checkedMoney(price / 2)
  return 0
}

export interface Totals {
  balance: Money
  reserve: Money
  free: Money
  debt: Money
  shortfall: Money
}

export function totals(s: State): Totals {
  const paid = s.payments.reduce(
    (sum, p) => checkedMoney(sum + checkedMoney(p.amount)),
    0,
  )
  const spent = s.sessions.reduce(
    (sum, session) => checkedMoney(sum + charge(session)),
    0,
  )
  const reserve = s.sessions.reduce(
    (sum, session) =>
      checkedMoney(sum + (session.status === 'plan' ? checkedMoney(session.price) : 0)),
    0,
  )
  const balance = checkedMoney(paid - spent)
  const remainder = checkedMoney(balance - reserve)
  return {
    balance,
    reserve,
    free: Math.max(0, remainder),
    debt: Math.max(0, -balance),
    shortfall: Math.max(0, -remainder),
  }
}
