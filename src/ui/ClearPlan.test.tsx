// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { commit, db, readState } from '../data/db'
import { totals } from '../ledger/money'
import ui from '../locales/ru/ui.json'
import { sample } from '../test/fixtures'
import { App } from './App'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 21, 12))
  await db.commands.clear()
  await db.snapshots.put({ id: 'rounds', state: sample() })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const click = async (name: string) =>
  userEvent.click(await screen.findByRole('button', { name }))
const amount = (value: number) => ui.releaseReservation.replace('{amount}', `${value} zł`)

it('requires confirmation, keeps payment, and restores sessions on undo', async () => {
  render(<App />)
  await click(ui.clearPlan)
  expect(screen.getByText(amount(360))).toBeVisible()
  expect(screen.queryByRole('checkbox')).toBeNull()
  await click(ui.back)
  expect(await readState()).toEqual(sample())
  await click(ui.clearPlan)
  await click(ui.confirmClearPlan)
  await screen.findByText(ui.planCleared)
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: ui.clearPlan })).toBeNull(),
  )
  expect(totals(await readState())).toMatchObject({ balance: 60000, reserve: 0 })
  await click(ui.undo)
  await screen.findByRole('button', { name: ui.clearPlan })
  expect(totals(await readState())).toEqual(totals(sample()))
})

it('preserves pending records by default and supports clearing them separately', async () => {
  vi.setSystemTime(new Date(2026, 11, 23, 12))
  render(<App />)
  await click(ui.tabs.calendar)
  await click(ui.clearPlan)
  expect(screen.getByRole('checkbox')).not.toBeChecked()
  expect(screen.getByText(amount(260))).toBeVisible()
  await click(ui.confirmClearPlan)
  await screen.findByText(ui.upcomingCleared)
  await waitFor(async () =>
    expect((await readState()).sessions).toEqual([sample().sessions[0]]),
  )
  await click(ui.clearPlan)
  expect(screen.getByText(ui.confirmClearPlan)).toBeDisabled()
  await userEvent.click(screen.getByRole('checkbox'))
  expect(screen.getByText(amount(100))).toBeVisible()
  await click(ui.confirmClearPlan)
  await screen.findByText(ui.planCleared)
  expect((await readState()).sessions).toHaveLength(0)
})

it('does not clear another tab’s edits', async () => {
  render(<App />)
  await click(ui.clearPlan)
  const updated = await commit({
    id: 'other',
    expectedRevision: 0,
    action: { type: 'kind', sessionId: 'mon', kind: 'sparring' },
  })
  await click(ui.confirmClearPlan)
  expect(await screen.findByRole('alert')).toHaveTextContent(ui.reopenForm)
  expect(await readState()).toEqual(updated)
})
