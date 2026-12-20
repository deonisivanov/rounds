import { expect, test } from 'vitest'
import { empty, sample } from '../test/fixtures'
import { parseAmount, totals } from './money'

test('preserves monetary precision and reserves', () => {
  expect(parseAmount('100,01')).toBe(10001)
  expect(parseAmount('100.01')).toBe(10001)
  for (const x of ['0', '-1', '1.001', '1e3', '']) expect(() => parseAmount(x)).toThrow()
  expect(totals(sample())).toEqual({
    balance: 60000,
    reserve: 36000,
    free: 24000,
    debt: 0,
    shortfall: 0,
  })
})

test('includes debt in the shortfall while reporting both separately', () => {
  const state = sample()
  state.payments = []
  state.sessions[0].status = 'attended'
  expect(totals(state)).toEqual({
    balance: -10000,
    reserve: 26000,
    free: 0,
    debt: 10000,
    shortfall: 36000,
  })
})

test('rejects unsafe amounts and totals', () => {
  expect(parseAmount('90071992547409.91')).toBe(Number.MAX_SAFE_INTEGER)
  expect(() => parseAmount('90071992547409.92')).toThrow()
  const state = empty(Number.MAX_SAFE_INTEGER)
  state.payments.push({ ...state.payments[0], id: 'extra', amount: 1 })
  expect(() => totals(state)).toThrow()
})
