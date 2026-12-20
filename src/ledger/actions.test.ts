import { expect, test } from 'vitest'
import errors from '../locales/ru/domain.json'
import { empty, sample } from '../test/fixtures'
import { changeKind, decide } from './actions'
import { totals } from './money'
import { history, report } from './report'

const day = '2026-12-20'

test('charges a cancellation fee without counting a visit', () => {
  const a = decide(sample(), 'mon', 'half', day)
  expect(totals(a)).toMatchObject({ balance: 55000, reserve: 26000, free: 29000 })
  expect(totals(decide(sample(), 'sun', 'half', day))).toMatchObject({
    balance: 57000,
    reserve: 30000,
    free: 27000,
  })
  expect(decide(a, 'mon', 'half', '2026-12-21')).toEqual(a)
  expect(report(a, '2026-12')).toMatchObject({ visits: 0, fees: 5000, spent: 5000 })
  expect(totals(decide(a, 'mon', 'plan', day))).toEqual(totals(sample()))
  expect(totals(decide(a, 'mon', 'cancelled', day)).balance).toBe(60000)
  expect(totals(decide(a, 'mon', 'attended', '2026-12-21')).balance).toBe(50000)
  expect(totals(decide(sample(), 'sun', 'cancelled', day))).toMatchObject({
    balance: 60000,
    reserve: 30000,
  })
  expect(report(decide(a, 'mon', 'cancelled', day), '2026-12').fees).toBe(0)
})

test('records a rescheduled session fee in the month of cancellation', () => {
  const s = sample()
  s.sessions[0].day = '2027-01-04'
  const a = decide(s, 'mon', 'half', '2026-12-31')
  expect(report(a, '2026-12').fees).toBe(5000)
  expect(report(a, '2027-01').fees).toBe(0)
  expect(history(a)).toContainEqual({
    type: 'half',
    id: 'mon',
    day: '2026-12-31',
    sessionDay: '2027-01-04',
    kind: 'individual',
    amount: -5000,
  })
  expect(a.sessions[0].originDay).toBe('2026-12-21')
})

test('updates debt, history and reports after a session type correction', () => {
  const s = { ...empty(1000), sessions: [sample().sessions[0]] }
  const a = decide(s, 'mon', 'half', day)
  expect(totals(a).debt).toBe(4000)
  const b = changeKind(a, 'mon', 'sparring')
  expect(totals(b).debt).toBe(2000)
  expect(report(b, '2026-12').fees).toBe(3000)
  expect(changeKind(b, 'mon', 'sparring')).toBe(b)
  const c = decide(b, 'mon', 'attended', '2026-12-21')
  expect(report(c, '2026-12')).toMatchObject({
    visits: 1,
    byKind: { individual: 0, sparring: 1 },
    fees: 0,
    spent: 6000,
    payments: 1000,
  })
  expect(c.sessions[0].feeDay).toBeUndefined()
  expect(history(c)).toEqual([
    {
      type: 'attended',
      id: 'mon',
      day: '2026-12-21',
      sessionDay: '2026-12-21',
      kind: 'sparring',
      amount: -6000,
    },
    { type: 'payment', id: 'payment', day, amount: 1000 },
  ])
})

test('validates dates, sessions and active slots', () => {
  const s = sample()
  expect(() => decide(s, 'mon', 'attended', day)).toThrow()
  expect(() => decide(s, 'unknown', 'missed', day)).toThrow()
  expect(() => changeKind(s, 'unknown', 'sparring')).toThrow()
  const a = decide(s, 'mon', 'missed', day)
  expect(report(a, '2026-12').plan).toBe(26000)
  a.sessions[1].day = a.sessions[0].day
  expect(() => decide(a, 'mon', 'plan', day)).toThrow()
  expect(s.sessions[0].status).toBe('plan')
})

test('rejects paid cancellations without a decision date in history', () => {
  const s = sample()
  s.sessions[0].status = 'half'
  expect(() => history(s)).toThrow()
})

test('charges only the final status across every pair of decisions', () => {
  const states = ['plan', 'attended', 'missed', 'cancelled', 'half'] as const
  let s = sample()
  for (const previous of states) {
    for (const next of states) {
      s = decide(s, 'mon', previous, '2026-12-21')
      s = decide(s, 'mon', next, '2026-12-22')
      const expected = next === 'half' ? 5000 : next === 'attended' ? 10000 : 0
      expect(totals(s).balance).toBe(60000 - expected)
      expect(report(s, '2026-12').spent).toBe(expected)
      expect(decide(s, 'mon', next, '2026-12-23')).toBe(s)
    }
  }
})

test('allows only one planned or attended session per day', () => {
  for (const existing of ['plan', 'attended'] as const) {
    const s = sample()
    s.sessions[1].day = s.sessions[0].day
    s.sessions[1].status = existing
    s.sessions[0].status = 'cancelled'
    for (const status of ['plan', 'attended'] as const) {
      expect(() => decide(s, 'mon', status, '2026-12-23')).toThrow(errors.dayOccupied)
    }
    s.sessions[1].status = 'cancelled'
    expect(decide(s, 'mon', 'attended', '2026-12-23').sessions[0].status).toBe('attended')
  }
})
