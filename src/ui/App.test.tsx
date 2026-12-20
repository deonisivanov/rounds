// @vitest-environment jsdom
import ru from '../test/ru.json'
import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db, readState } from '../data/db'
import { totals } from '../ledger/money'
import { history, report } from '../ledger/report'
import { plan } from '../schedule/plan'
import { empty, sample } from '../test/fixtures'
import { App } from './App'

const seed = (state = sample()) => db.snapshots.put({ id: 'rounds', state })
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 20, 12))
  await db.commands.clear()
  await seed()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
const click = async (label: string | RegExp) =>
  userEvent.click(await screen.findByText(label))
const openActions = async () =>
  userEvent.click(await screen.findByRole('button', { name: ru.moreActions }))
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
it('keeps all four tabs in sync', async () => {
  const user = userEvent.setup()
  render(<App />)
  await user.click(await screen.findByText(ru.calendar))
  await user.click(screen.getByLabelText(ru.december21))
  await openActions()
  await user.click(screen.getByText(ru.cancelSession))
  await user.click(screen.getByText(new RegExp(ru.charge50, 'i')))
  await user.click(screen.getByText(ru.transactions))
  expect(await screen.findByText(new RegExp(ru.halfFeeCancellation))).toBeVisible()
  await user.click(screen.getByText(ru.statistics))
  expect(screen.getByText(ru.noVisits)).toBeVisible()
  expect(screen.getByText(ru.paidCancellations).parentElement).toHaveTextContent('50 zł')
  await click(ru.transactions)
  await click(new RegExp(ru.halfFeeCancellation))
  await openActions()
  await click(ru.cancelSession)
  expect(
    screen.getByRole('button', { name: new RegExp(ru.cancellation50Pattern) }),
  ).toBeDisabled()
  await click(ru.free)
  await screen.findByText(ru.free)
  await waitFor(() =>
    expect(screen.queryByText(new RegExp(ru.halfFeeCancellation))).toBeNull(),
  )
  expect(report(await readState(), '2026-12').spent).toBe(0)
})
it('handles repeated top-ups, stale forms, corrections and deletion', async () => {
  await seed(empty())
  render(<App />)
  await click(ru.transactions)
  await click(ru.topUp)
  change(ru.amount, '12,35')
  const old = screen.getByText(ru.save)
  act(() => {
    old.click()
    old.click()
  })
  await click('+12,35 zł')
  change(ru.amount, '40.55')
  old.click()
  expect(history(await readState())).toHaveLength(1)
  await click(ru.save)
  await click('+40,55 zł')
  expect(report(await readState(), '2026-12').payments).toBe(4055)
  await click(ru.remove)
  await click(ru.confirmDeletion)
  await screen.findByText(ru.emptyTransactions)
  expect(report(await readState(), '2026-12').payments).toBe(0)
})
it('handles twenty taps, forecasts and another top-up', async () => {
  await seed(empty(30000))
  render(<App />)
  const button = await screen.findByRole('button', { name: ru.scheduleSessions })
  act(() => {
    for (let i = 0; i < 20; i++) button.click()
  })
  await waitFor(() => expect(button).not.toBeInTheDocument())
  expect(await readState()).toMatchObject({ revision: 1, sessions: [{}, {}, {}] })
  expect(totals(await readState())).toMatchObject({ free: 4000, reserve: 26000 })
  await click(ru.threeSessionsByDecember23)
  expect(screen.getByText(ru.reserved260Paid)).toBeVisible()
  await click(ru.calendar)
  expect(screen.queryByRole('button', { name: ru.scheduleSessions })).toBeNull()
  await click(ru.threeSessionsByDecember23)
  expect(screen.getByText(new RegExp(ru.december25ShortfallPattern))).toBeVisible()
  await click(ru.transactions)
  await click(ru.topUp)
  change(ru.amount, '60')
  await click(ru.save)
  await screen.findByText('+60 zł')
  for (const tab of [ru.home, ru.calendar]) {
    await click(tab)
    expect(await screen.findByRole('button', { name: ru.scheduleSessions })).toBeEnabled()
  }
})
it('separates the weekly schedule from the affordable plan', async () => {
  await seed(empty(30000))
  render(<App />)
  await click(ru.schedule)
  change(ru.tuesday, 'individual')
  change(ru.thursday, 'sparring')
  expect(screen.getByText(ru.sixSessionsPerWeek)).toBeVisible()
  expect(screen.getByText(new RegExp(ru.threeAffordableSessions))).toBeVisible()
  await click(ru.save)
  await screen.findByText(ru.scheduleSaved)
  expect((await readState()).week[1]).toBe('individual')
})
it('adds a session with a surcharge and moves it across months', async () => {
  await seed(empty())
  render(<App />)
  await screen.findByText(ru.addManually)
  expect(screen.queryByRole('button', { name: ru.scheduleSessions })).toBeNull()
  expect(screen.queryByText(new RegExp(ru.shortfall))).toBeNull()
  await click(ru.addManually)
  change(ru.sessionDate, '2027-01-03')
  expect(screen.getByText(ru.surcharge100)).toBeVisible()
  expect((await readState()).revision).toBe(0)
  await click(ru.addWithSurcharge)
  await screen.findByText(ru.planSurcharge100)
  await click(ru.calendar)
  expect(screen.getByText(ru.january2027)).toBeVisible()
  await click(ru.reschedule)
  change(ru.newDate, '2027-02-04')
  await click(ru.save)
  await screen.findByText(ru.february2027)
  await click(ru.statistics)
  expect(screen.getByText(ru.plan).parentElement).toHaveTextContent('100 zł')
  await click(ru.home)
  expect(await screen.findByText(new RegExp(ru.thursdayFebruary4))).toBeVisible()
})
it('records attendance today, changes session type and undoes the change', async () => {
  await seed(plan(empty(10000), '2026-12-20', 'auto'))
  render(<App />)
  await click(ru.calendar)
  await click(ru.attended)
  await screen.findByText(ru.charged60)
  await openActions()
  await click(ru.changeType)
  await click(ru.individual100)
  await screen.findByText(ru.typeChanged)
  expect(history(await readState()).find((row) => row.type === 'attended')?.amount).toBe(
    -10000,
  )
  expect(report(await readState(), '2026-12').spent).toBe(10000)
  await click(ru.undo)
  await waitFor(async () => expect(totals(await readState()).balance).toBe(4000))
})
it('respects budget boundaries and allows reversible replanning', () => {
  const fund = (amount: number) => plan(empty(amount), '2026-12-21', 'auto')
  const base = fund(100000)
  expect(base.sessions).toHaveLength(10)
  expect(plan(base, '2026-12-21', 'auto')).toBe(base)
  expect(fund(9999).sessions).toHaveLength(0)
  expect(fund(10000).sessions).toHaveLength(1)
  const cheap = plan(
    { ...base, week: base.week.map((x) => (x ? 'sparring' : null)) as typeof base.week },
    '2026-12-21',
    'rebuild',
  )
  expect(cheap.sessions.length).toBeGreaterThan(10)
  expect(plan({ ...cheap, week: base.week }, '2026-12-21', 'rebuild').sessions).toEqual(
    base.sessions,
  )
})
it('requires a surcharge for an unfunded plan and keeps manual entries', async () => {
  await seed(empty())
  render(<App />)
  await click(ru.addManually)
  change(ru.entryMode, 'count')
  change(ru.quantity, '2')
  expect(screen.getByText(ru.surcharge160)).toBeVisible()
  expect((await readState()).sessions).toHaveLength(0)
  await click(ru.addWithSurcharge)
  await screen.findByText(ru.planSaved)
  expect(await screen.findByText(ru.twoSessionsByDecember21)).toBeInTheDocument()
  expect(screen.queryByText(new RegExp(ru.planPaid))).toBeNull()
  await click(ru.schedule)
  change(ru.monday, '')
  await click(ru.save)
  await screen.findByText(ru.scheduleSaved)
  expect((await readState()).sessions).toHaveLength(2)
})
it('retains fractional amounts and history across restarts and replanning', async () => {
  const s = empty(46031)
  s.sessions = [
    {
      ...sample().sessions[3],
      source: 'manual',
      status: 'attended',
      day: '2026-12-20',
      originDay: '2026-12-20',
    },
  ]
  await seed(s)
  const app = render(<App />)
  await click(ru.schedule)
  change(ru.tuesday, 'sparring')
  await click(ru.save)
  await screen.findByText(ru.scheduleSaved)
  app.unmount()
  render(<App />)
  await screen.findByText(/400,31/)
  const state = await readState()
  expect(state.sessions).toContainEqual(s.sessions[0])
  expect(report(state, '2026-12')).toMatchObject({
    payments: 46031,
    spent: 6000,
    visits: 1,
  })
  expect(history(state)).toHaveLength(2)
})
it('persists explicitly confirmed debt for a manual visit', async () => {
  await seed(empty())
  render(<App />)
  await click(ru.addManually)
  change(ru.status, 'yes')
  await click(ru.addWithSurcharge)
  await screen.findByText(ru.debt100)
  const s = await readState()
  expect(history(s)[0].amount).toBe(-10000)
  expect(report(s, '2026-12').spent).toBe(10000)
  expect(plan(s, '2026-12-20', 'auto')).toBe(s)
})
it('restarts the 2.5-second timer for a second top-up notice', async () => {
  await seed(empty())
  render(<App />)
  await click(ru.transactions)
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  async function deposit(amount: string) {
    fireEvent.click(screen.getByText(ru.topUp))
    change(ru.amount, amount)
    fireEvent.click(screen.getByText(ru.save))
    for (let i = 0; i < 50 && !screen.queryByText(`+${amount} zł`); i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0)
        await new Promise<void>((resolve) => setImmediate(resolve))
      })
    }
    expect(screen.getByText(`+${amount} zł`)).toBeVisible()
    expect(screen.getByText(ru.topUpSaved)).toBeVisible()
  }
  await deposit('10')
  act(() => vi.advanceTimersByTime(2000))
  await deposit('20')
  act(() => vi.advanceTimersByTime(2499))
  expect(screen.getByText(ru.topUpSaved)).toBeVisible()
  act(() => vi.advanceTimersByTime(1))
  expect(screen.queryByText(ru.topUpSaved)).toBeNull()
})

it('restores the reserve on every screen after correcting the type and reversing attendance', async () => {
  await seed(empty(100000))
  vi.setSystemTime(new Date(2026, 11, 21, 12))
  render(<App />)
  await click(ru.addManually)
  change(ru.status, 'yes')
  await click(ru.add)
  await screen.findByText('900')
  await click(ru.calendar)
  expect(screen.getByText(new RegExp(ru.attendedStatus))).toBeVisible()
  await click(ru.transactions)
  expect(screen.getByText('−100 zł').parentElement).toHaveTextContent(ru.individual)
  await click(ru.statistics)
  expect(screen.getByText(new RegExp(ru.individuals))).toHaveTextContent(ru.oneIndividual)
  expect(screen.getByText(ru.expenses).parentElement).toHaveTextContent('100 zł')
  await click(ru.transactions)
  await click('−100 zł')
  await openActions()
  await click(ru.changeType)
  await click(ru.sparring60)
  await screen.findByText('−60 zł')
  expect(screen.queryByText('−100 zł')).toBeNull()
  await click(ru.home)
  expect(await screen.findByText('940')).toBeVisible()
  await click(ru.statistics)
  expect(screen.getByText(new RegExp(ru.individuals))).toHaveTextContent(ru.noIndividuals)
  expect(screen.getByText(new RegExp(ru.sparrings))).toHaveTextContent(ru.oneSparring)
  expect(screen.getByText(ru.expenses).parentElement).toHaveTextContent('60 zł')
  await click(ru.calendar)
  expect(screen.getByText(ru.sparring)).toBeVisible()
  expect(screen.getByText(new RegExp(ru.attendedStatus))).toBeVisible()
  await click(ru.returnToPlan)
  await screen.findByText(new RegExp(ru.plannedStatus))
  await click(ru.home)
  await screen.findByText(/^1\s000$/)
  expect(screen.getByText(ru.remaining940)).toBeVisible()
  expect(screen.getByText(ru.reserved60)).toBeVisible()
  await click(ru.transactions)
  expect(screen.queryByText(new RegExp(ru.sessionOrChargePattern))).toBeNull()
  await click(ru.statistics)
  expect(screen.getByText(new RegExp(ru.sparrings))).toHaveTextContent(ru.noSparrings)
  expect(screen.getByText(ru.expenses).parentElement).toHaveTextContent('0 zł')
  expect(screen.getByText(ru.plan).parentElement).toHaveTextContent('60 zł')
})

it('rejects a top-up dated tomorrow', async () => {
  render(<App />)
  await click(ru.transactions)
  await click(ru.topUp)
  change(ru.amount, '100')
  change(ru.paymentDate, '2026-12-21')
  expect(screen.getByLabelText(ru.paymentDate)).toBeInvalid()
  await click(ru.save)
  expect(screen.getByLabelText(ru.amount)).toHaveValue('100')
  expect(await readState()).toEqual(sample())
})

it('replans three days a week after a backdated payment and a shifted weekend', async () => {
  await seed(empty())
  render(<App />)
  await click(ru.transactions)
  await click(ru.topUp)
  change(ru.amount, '600')
  change(ru.paymentDate, '2026-12-19')
  await click(ru.save)
  await screen.findByText('+600 zł')
  await click(ru.calendar)

  for (const date of ['2026-12-18', '2026-12-19', '2026-12-20']) {
    await click(ru.addManually)
    change(ru.sessionDate, date)
    change(ru.kind, date.endsWith('20') ? 'sparring' : 'individual')
    change(ru.status, 'yes')
    await click(ru.add)
    await waitFor(async () =>
      expect(
        (await readState()).sessions.some(
          (s) => s.day === date && s.status === 'attended',
        ),
      ).toBe(true),
    )
  }
  await click(ru.schedule)
  change(ru.monday, '')
  await click(ru.save)
  await screen.findByText(ru.scheduleSaved)
  const state = await readState()
  expect(state.payments[0].day).toBe('2026-12-19')
  expect(totals(state)).toMatchObject({ balance: 34000, reserve: 26000, free: 8000 })
  expect(state.sessions.filter((s) => s.status === 'plan').map((s) => s.day)).toEqual([
    '2026-12-23',
    '2026-12-25',
    '2026-12-27',
  ])
  await waitFor(() =>
    expect(screen.queryByRole('button', { name: ru.scheduleSessions })).toBeNull(),
  )
})

it('explains the cost of the five planned sessions without projecting another purchase', async () => {
  const state = plan(empty(44000), '2026-12-20', { start: '2026-12-21', count: 5 })
  await seed(state)
  render(<App />)
  await screen.findByText('440')
  expect(screen.getByText(ru.missing20)).toBeVisible()
  expect(screen.queryByText(/120 zł/)).toBeNull()
  expect(screen.queryByRole('button', { name: ru.scheduleSessions })).toBeNull()
  await click(ru.reserved460)
  expect(screen.getByRole('dialog')).toHaveTextContent(ru.planBreakdown)
  expect(screen.getByRole('dialog')).toHaveTextContent('460 zł')
  expect(await readState()).toEqual(state)
  expect(totals(await readState())).toMatchObject({
    balance: 44000,
    reserve: 46000,
    debt: 0,
    shortfall: 2000,
  })
  expect(screen.getByRole('dialog')).toHaveTextContent('20 zł')
  expect(screen.getByRole('dialog').querySelectorAll('.plan-ledger button')).toHaveLength(
    5,
  )
})

it('guards the calendar decision when a second tap lands on the replacement action', async () => {
  await seed(plan(empty(10000), '2026-12-20', 'auto'))
  render(<App />)
  await click(ru.calendar)
  await click(ru.attended)
  const revert = await screen.findByText(ru.returnToPlan)
  expect(revert).toBeDisabled()
  fireEvent.click(revert)
  await waitFor(() => expect(revert).toBeEnabled())
  expect(totals(await readState()).balance).toBe(4000)
})
