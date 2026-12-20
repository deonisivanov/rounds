// @vitest-environment jsdom
import errors from '../locales/ru/domain.json'
import labels from '../locales/ru/ui.json'
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { decide } from '../ledger/actions'
import { empty, sample } from '../test/fixtures'
import { Settings } from '../ui/Settings'
import { inspect, restore, serialize } from './backup'
import { db, readState } from './db'

beforeEach(async () => {
  await db.snapshots.put({ id: 'rounds', state: sample() })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('round-trips valid backups and rejects corrupted data', async () => {
  const a = decide(sample(), 'sun', 'half', '2026-12-20')
  expect(inspect(serialize(a))).toEqual(a)
  for (const raw of ['{', '{}', '{"schema":999}']) expect(() => inspect(raw)).toThrow()
  const broken = JSON.parse(serialize(a))
  broken.sessions[0].price = 9999
  expect(() => inspect(JSON.stringify(broken))).toThrow()
  await expect(restore('{}', 0)).rejects.toThrow()
  expect(await readState()).toEqual(sample())
})
it('validates every record and active date', () => {
  const s = sample()
  for (const change of [
    { day: '2026-02-29' },
    { originDay: null },
    { source: 'test' },
    { edited: 0 },
    { id: 'wed' },
    { id: 'payment' },
    { revision: 1 },
    { day: '2026-12-23' },
    { feeDay: '2026-12-21' },
    { status: 'half' },
    { kind: 'sparring' },
    { status: 'done' },
  ]) {
    expect(() =>
      inspect(
        JSON.stringify({
          ...s,
          sessions: [...s.sessions.slice(1), { ...s.sessions[0], ...change }],
        }),
      ),
    ).toThrow()
  }
  for (const change of [
    { payments: null },
    { week: [] },
    { theme: 'blue' },
    { demo: true },
    { schema: 2 },
    { payments: [{ ...s.payments[0], amount: 1.2 }] },
  ]) {
    expect(() => inspect(JSON.stringify({ ...s, ...change }))).toThrow()
  }
})
it('imports personal history and weekly preferences from the prototype', () => {
  const legacy = {
    schema: 'rounds-local-01',
    demo: false,
    days: [1, 0, -1, 0, -1, 0, -1],
    payments: [{ id: 1, d: '2025-01-01', amt: 12.34 }],
    edits: {
      a: { id: 'a', d: '2025-01-03', t: 0, s: 'done' },
      b: { id: 'b', d: '2025-01-04', t: 1, s: 'cancel' },
      c: { id: 'c', d: '2025-01-05', t: 1, s: 'plan', origin: '2025-01-06' },
    },
  }
  const state = inspect(JSON.stringify(legacy))
  expect(state.week).toEqual(sample().week)
  expect(state.payments[0].amount).toBe(1234)
  expect(state.sessions.map((x) => x.status)).toEqual(['attended', 'cancelled', 'plan'])
  expect(state.sessions[2].originDay).toBe('2025-01-06')
  for (const change of [
    { demo: true },
    { edits: [] },
    { payments: [...legacy.payments, ...legacy.payments] },
    { edits: { a: { ...legacy.edits.a, d: '2025-02-29' } } },
  ]) {
    expect(() => inspect(JSON.stringify({ ...legacy, ...change }))).toThrow()
  }
})
it('preserves stored data on conflicts and quota failures', async () => {
  const raw = serialize(empty())
  await expect(restore(raw, 1)).rejects.toThrow(errors.dataChanged)
  const put = db.snapshots.put.bind(db.snapshots)
  vi.spyOn(db.snapshots, 'put').mockImplementationOnce((row) =>
    put(row).then(() => {
      throw new DOMException('Storage full', 'QuotaExceededError')
    }),
  )
  await expect(restore(raw, 0)).rejects.toThrow()
  expect(await readState()).toEqual(sample())
  await restore(raw, 0)
  expect(await readState()).toEqual({ ...empty(), revision: 1 })
})
it('keeps stored data intact during preview and cancellation', async () => {
  render(
    createElement(Settings, {
      state: sample(),
      today: '2026-12-24',
      saved: vi.fn(),
      close: vi.fn(),
    }),
  )
  const file = {
    text: async () => serialize(decide(sample(), 'sun', 'half', '2026-12-20')),
  }
  fireEvent.change(screen.getByLabelText(labels.restore), { target: { files: [file] } })
  await screen.findByText(/570 zł/)
  screen.getByText(/200 zł/)
  fireEvent.click(screen.getByText(labels.cancelImport))
  expect(screen.queryByText(labels.replaceData)).toBeNull()
  expect(await readState()).toEqual(sample())
})
it('replaces the history once after explicit confirmation', async () => {
  const saved = vi.fn()
  render(
    createElement(Settings, {
      state: sample(),
      today: '2026-12-24',
      saved,
      close: vi.fn(),
    }),
  )
  const file = { text: async () => serialize(empty(1234)) }
  fireEvent.change(screen.getByLabelText(labels.restore), { target: { files: [file] } })
  const button = await screen.findByText(labels.replaceData)
  expect(await readState()).toEqual(sample())
  fireEvent.click(button)
  fireEvent.click(button)
  await waitFor(() => expect(saved).toHaveBeenCalledTimes(1))
  const expected = empty(1234)
  expected.payments[0].revision = expected.revision = 1
  expect(await readState()).toEqual(expected)
  expect(saved).toHaveBeenCalledTimes(1)
})
