// @vitest-environment jsdom
import ru from '../test/ru.json'
import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as storage from '../data/db'
import { commit, db, readState } from '../data/db'
import { totals } from '../ledger/money'
import { sample } from '../test/fixtures'
import { Home, useToday } from './Home'
import { Toast } from './Toast'

beforeEach(async () => {
  await db.commands.clear()
  await db.snapshots.put({ id: 'rounds', state: sample() })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})
const click = async (label: string | RegExp) =>
  userEvent.setup().click(await screen.findByText(label))
it('requires an explicit choice for a missed session and restores the reserve on undo', async () => {
  render(<Home today="2026-12-23" />)
  await click(ru.missed)
  expect(screen.getByText(new RegExp(ru.charge50, 'i'))).toBeVisible()
  expect(totals(await readState()).balance).toBe(60000)
  await click(new RegExp(ru.charge50, 'i'))
  expect(await screen.findByText(ru.charged50)).toBeVisible()
  await click(ru.undo)
  await waitFor(async () => expect(totals(await readState()).reserve).toBe(36000))
})
it('dismisses the choice and advances the queue after a free cancellation', async () => {
  render(<Home today="2026-12-24" />)
  await click(ru.missed)
  await userEvent.click(screen.getByLabelText(ru.close))
  expect(await readState()).toEqual(sample())
  await click(ru.missed)
  await click(ru.free)
  expect(await screen.findByText(ru.wednesdayDecember23)).toBeVisible()
  expect(totals(await readState()).free).toBe(34000)
})
it('charges half the sparring fee', async () => {
  const state = sample()
  state.sessions = state.sessions.slice(-1)
  await db.snapshots.put({ id: 'rounds', state })
  render(<Home today="2026-12-28" />)
  await click(ru.missed)
  await click(new RegExp(ru.charge30, 'i'))
  expect(await screen.findByText(ru.charged30)).toBeVisible()
  expect(totals(await readState()).balance).toBe(57000)
})
it('preserves the reserve on rescheduling and retains input on a date conflict', async () => {
  const select = vi.fn()
  render(<Home today="2026-12-23" onSelect={select} />)
  await click(ru.reschedule)
  const field = screen.getByLabelText(ru.newDate)
  fireEvent.change(field, { target: { value: '2026-12-25' } })
  await click(ru.save)
  expect(await screen.findByText(new RegExp(ru.occupiedDay))).toBeVisible()
  expect(field).toHaveValue('2026-12-25')
  fireEvent.change(field, { target: { value: '2027-01-03' } })
  await click(ru.save)
  await waitFor(() => expect(select).toHaveBeenCalledWith('2027-01-03'))
  expect(totals(await readState())).toEqual(totals(sample()))
})
it('allows same-day attendance and ignores stale undo actions', async () => {
  render(<Home today="2026-12-21" />)
  await userEvent.click(await screen.findByLabelText(ru.markTodayAttended))
  await screen.findByText(ru.charged100)
  await commit({
    id: 'correction',
    expectedRevision: 1,
    action: { type: 'decide', today: '2026-12-21', sessionId: 'mon', status: 'missed' },
  })
  await click(ru.undo)
  expect(await screen.findByRole('alert')).toBeVisible()
  expect((await readState()).sessions[0].status).toBe('missed')
})
it('dismisses a short informational notice without motion', () => {
  vi.useFakeTimers()
  render(<Toast message={ru.done} />)
  act(() => vi.advanceTimersByTime(2499))
  expect(screen.getByText(ru.done)).toBeVisible()
  act(() => vi.advanceTimersByTime(1))
  expect(screen.queryByText(ru.done)).toBeNull()
})
function Clock() {
  return <time>{useToday()}</time>
}
it('checks the local date at midnight and on resume', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 59))
  render(<Clock />)
  act(() => vi.advanceTimersByTime(1100))
  expect(screen.getByText('2027-01-01')).toBeVisible()
  vi.setSystemTime(new Date(2027, 0, 4))
  fireEvent(document, new Event('visibilitychange'))
  expect(screen.getByText('2027-01-04')).toBeVisible()
})
it('prompts to reopen the form after a conflict', async () => {
  render(<Home today="2026-12-23" />)
  await click(ru.missed)
  await commit({
    id: 'other',
    expectedRevision: 0,
    action: { type: 'theme', theme: 'dark' },
  })
  await click(ru.free)
  expect(await screen.findByRole('alert')).toHaveTextContent(new RegExp(ru.reopenForm))
  expect(totals(await readState()).reserve).toBe(36000)
})
it('applies a double undo only once and keeps the new notice', async () => {
  render(<Home today="2026-12-24" />)
  await click(ru.attended)
  const undo = await screen.findByText(ru.undo)
  let finish!: () => void
  const deferred = new Promise<ReturnType<typeof sample>>((resolve) => {
    finish = () => resolve(sample())
  })
  const spy = vi.spyOn(storage, 'commit').mockImplementationOnce(() => deferred)
  act(() => {
    undo.click()
    undo.click()
  })
  await waitFor(() => expect(spy).toHaveBeenCalledTimes(1))
  await click(ru.missed)
  await click(new RegExp(ru.charge50))
  await screen.findByText(ru.charged50)
  await act(async () => {
    finish()
    await deferred
  })
  expect(screen.getByText(ru.charged50)).toBeVisible()
  expect(spy.mock.calls.filter(([cmd]) => cmd.action.type === 'undo')).toHaveLength(1)
})

it('ignores a rapid second tap after switching to the next session', async () => {
  render(<Home today="2026-12-24" />)
  await click(ru.attended)
  await screen.findByText(ru.wednesdayDecember23)
  await screen.findByText(ru.charged100)
  const next = screen.getByRole('button', { name: ru.attended })
  fireEvent.click(next)
  expect(next).toBeDisabled()
  await waitFor(() => expect(next).toBeEnabled())
  expect((await readState()).sessions[1].status).toBe('plan')
  await click(ru.undo)
  await waitFor(async () => expect(totals(await readState()).reserve).toBe(36000))
})
