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
import ru from '../test/ru.json'
import { App } from './App'

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 21, 12))
  await db.commands.clear()
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

async function openDelete(state = sample()) {
  await db.snapshots.put({ id: 'rounds', state })
  render(<App />)
  await userEvent.click(await screen.findByText(ru.calendar))
  await userEvent.click(screen.getByLabelText(ru.december21))
  await userEvent.click(await screen.findByRole('button', { name: ru.moreActions }))
  await userEvent.click(screen.getByText(ui.remove))
  expect(screen.getByRole('dialog', { name: ui.deleteSessionTitle })).toHaveTextContent(
    ru.december21,
  )
}

it('releases the reserve only after confirmation and restores it from the toast', async () => {
  await openDelete()
  expect(
    screen.getByText(ui.releaseReservation.replace('{amount}', '100 zł')),
  ).toBeVisible()
  await userEvent.click(screen.getByText(ui.back))
  expect(await readState()).toEqual(sample())
  await userEvent.click(await screen.findByRole('button', { name: ru.moreActions }))
  await userEvent.click(screen.getByText(ui.remove))
  await userEvent.click(screen.getByText(ui.deleteSession))
  await screen.findByText(ui.sessionDeleted)
  await screen.findByText(ui.noSessions)
  expect(totals(await readState())).toMatchObject({ balance: 60000, reserve: 26000 })
  await userEvent.click(screen.getByText(ui.undo))
  await waitFor(async () => expect(totals(await readState())).toEqual(totals(sample())))
  await screen.findByRole('button', { name: ru.moreActions })
})

it.each(['attended', 'half', 'cancelled', 'missed'] as const)(
  'explains deletion for %s',
  async (status) => {
    const state = sample()
    state.sessions[0].status = status
    if (status === 'half') state.sessions[0].feeDay = '2026-12-21'
    await openDelete(state)
    const amount = status === 'attended' ? 100 : status === 'half' ? 50 : 0
    expect(
      screen.getByText(
        amount ? ui.reverseCharge.replace('{amount}', `${amount} zł`) : ui.noChargeChange,
      ),
    ).toBeVisible()
    await userEvent.click(screen.getByText(ui.deleteSession))
    await screen.findByText(ui.sessionDeleted)
    expect(totals(await readState()).balance).toBe(60000)
  },
)

it('rejects a stale deletion after another tab changes the record', async () => {
  await openDelete()
  await commit({
    id: 'external',
    expectedRevision: 0,
    action: { type: 'kind', sessionId: 'mon', kind: 'sparring' },
  })
  await userEvent.click(screen.getByText(ui.deleteSession))
  expect(await screen.findByRole('alert')).toHaveTextContent(ui.reopenForm)
  expect((await readState()).sessions).toHaveLength(4)
})
