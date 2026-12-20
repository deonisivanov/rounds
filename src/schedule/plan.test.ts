import { expect, test } from 'vitest'
import { totals } from '../ledger/money'
import { empty, sample } from '../test/fixtures'
import { addDays, weekIndex } from './dates'
import { addSession, move, pending, plan, preview } from './plan'

test('keeps overdue reserves and avoids duplicate plans', () => {
  const d = '2026-12-21'
  const a = plan(empty(100000), d, 'auto')
  expect(a.sessions).toHaveLength(10)
  expect(totals(a).free).toBe(8000)
  expect(plan(a, d, 'auto')).toEqual(a)
  expect(pending(sample(), '2026-12-23').map((x) => x.id)).toEqual(['mon'])
  expect(totals(plan(sample(), '2026-12-23', 'auto')).reserve).toBe(56000)
  expect(() => move(sample(), 'mon', '2026-12-23')).toThrow()
})

test('reports funding gaps and allows manual planning', () => {
  const s = empty(100000)
  expect(preview(s, '2026-12-21', 'auto')).toMatchObject({
    nextUnfundedDay: '2027-01-08',
    shortage: 2000,
  })
  const manual = plan(empty(), '2026-12-20', { start: '2026-12-21', count: 2 })
  expect(manual.sessions).toHaveLength(2)
  expect(totals(manual).shortfall).toBe(20000)
  expect(manual.sessions.every((x) => x.source === 'manual')).toBe(true)
  expect(addSession(manual, '2026-12-22', 'sparring').sessions).toHaveLength(3)
  expect(() => addSession(manual, '2026-12-21', 'individual')).toThrow()
})

test('preserves moved, cancelled and past sessions when rebuilding', () => {
  const s = move(sample(), 'wed', '2026-12-24')
  s.sessions[2].status = 'half'
  s.sessions[2].feeDay = '2026-12-20'
  s.week = [
    'individual',
    'individual',
    'individual',
    'individual',
    'individual',
    'individual',
    'individual',
  ]
  const result = plan(s, '2026-12-23', 'rebuild')
  expect(result.sessions.find((x) => x.id === 'mon')).toEqual(s.sessions[0])
  expect(result.sessions.find((x) => x.id === 'wed')).toEqual(s.sessions[1])
  expect(result.sessions.find((x) => x.id === 'fri')).toEqual(s.sessions[2])
  expect(result.sessions.filter((x) => x.day === '2026-12-23')).toHaveLength(0)
  expect(result.sessions.filter((x) => x.day === '2026-12-25')).toHaveLength(1)
})

test('handles local dates and year boundaries', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  expect(addDays('2027-03-28', 1)).toBe('2027-03-29')
  expect(weekIndex('2026-12-21')).toBe(0)
  expect(() => addDays('2027-02-29', 1)).toThrow()
  const s = empty()
  s.week = [
    'individual',
    'individual',
    'individual',
    'individual',
    'individual',
    'individual',
    'individual',
  ]
  const month = plan(s, '2026-12-31', { start: '2026-12-31', months: 1 })
  expect(month.sessions).toHaveLength(31)
  expect(month.sessions.at(-1)?.day).toBe('2027-01-30')
  s.week = [null, null, null, null, null, null, null]
  expect(plan(s, '2026-12-21', 'auto')).toBe(s)
})

test('blocks attended dates and permits manual additions on cancelled dates', () => {
  const s = sample()
  s.sessions[1].status = 'attended'
  expect(() => move(s, 'mon', '2026-12-23')).toThrow()
  expect(() => addSession(s, '2026-12-23', 'individual')).toThrow()
  s.sessions[1].status = 'cancelled'
  const a = addSession(s, '2026-12-23', 'sparring')
  expect(a.sessions.filter((x) => x.day === '2026-12-23')).toHaveLength(2)
  expect(move(a, 'mon', '2026-12-21')).toBe(a)
  expect(() => plan(s, '2026-12-21', { start: '2026-12-21', count: Infinity })).toThrow()
  expect(() => plan(s, '2026-12-21', { start: '2026-12-20', count: 1 })).toThrow()
})
