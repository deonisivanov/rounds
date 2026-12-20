import errors from '../locales/ru/domain.json'
import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { totals } from '../ledger/money'
import { history, report } from '../ledger/report'
import { sample } from '../test/fixtures'
import type { Command } from './commands'
import { commit, db, readState, replaceState } from './db'

beforeEach(async () => {
  await db.delete()
  await db.open()
  await replaceState(sample(), 0)
})

test('atomic, duplicate and stale commands', async () => {
  const revision = (await readState()).revision
  const cancelMon: Command = {
    id: 'c1',
    expectedRevision: revision,
    action: { type: 'decide', sessionId: 'mon', status: 'half', today: '2026-12-20' },
  }
  const first = await commit(cancelMon)
  expect(await commit(cancelMon)).toEqual(first)
  await expect(commit({ ...cancelMon, id: 'c2' })).rejects.toThrow()
  expect(totals(await readState()).balance).toBe(55000)
  await expect(
    commit(
      {
        ...cancelMon,
        id: 'c3',
        expectedRevision: first.revision,
        action: { type: 'decide', sessionId: 'wed', status: 'half', today: '2026-12-20' },
      },
      () => {
        throw new Error('Abort')
      },
    ),
  ).rejects.toThrow()
  expect(await readState()).toEqual(first)
})

test('undo survives unrelated payment but cannot override a newer session change or restore', async () => {
  const start = await readState()
  const first = await commit({
    id: 'c1',
    expectedRevision: start.revision,
    action: { type: 'decide', sessionId: 'mon', status: 'half', today: '2026-12-20' },
  })
  const paid = await commit({
    id: 'p1',
    expectedRevision: first.revision,
    action: {
      type: 'payment',
      today: '2026-12-20',
      paymentId: 'p1',
      day: '2026-12-20',
      amount: 10000,
    },
  })
  const reverted = await commit({
    id: 'u1',
    expectedRevision: paid.revision,
    action: { type: 'undo', commandId: 'c1' },
  })
  expect(totals(reverted).balance).toBe(70000)
  expect(reverted.sessions[0].status).toBe('plan')
  const second = await commit({
    id: 'c2',
    expectedRevision: reverted.revision,
    action: { type: 'decide', sessionId: 'mon', status: 'half', today: '2026-12-20' },
  })
  const restored = await replaceState(second, second.revision)
  await expect(
    commit({
      id: 'u2',
      expectedRevision: restored.revision,
      action: { type: 'undo', commandId: 'c2' },
    }),
  ).rejects.toThrow()
})

test('payment CRUD, no-op, schedule and input validation', async () => {
  const start = await readState()
  const action = {
    type: 'payment',
    today: '2026-12-20',
    paymentId: 'new',
    day: '2026-12-20',
    amount: 10000,
  } as const
  const paid = await commit({ id: 'new1', expectedRevision: start.revision, action })
  expect(await commit({ id: 'new2', expectedRevision: paid.revision, action })).toEqual(
    paid,
  )
  const edited = await commit({
    id: 'edit1',
    expectedRevision: paid.revision,
    action: { ...action, amount: 20000 },
  })
  expect(totals(edited).balance).toBe(80000)
  expect(report(edited, '2026-12').payments).toBe(80000)
  expect(history(edited).filter((x) => x.id === 'new')).toEqual([
    { type: 'payment', id: 'new', day: '2026-12-20', amount: 20000 },
  ])
  const removed = await commit({
    id: 'del1',
    expectedRevision: edited.revision,
    action: { type: 'deletePayment', paymentId: 'new' },
  })
  expect(totals(removed).balance).toBe(60000)
  expect(report(removed, '2026-12').payments).toBe(60000)
  expect(history(removed).some((x) => x.id === 'new')).toBe(false)
  await expect(
    commit({
      id: 'bad',
      expectedRevision: removed.revision,
      action: { ...action, day: '2026-02-30' },
    }),
  ).rejects.toThrow()
})

test('no-op plan writes no snapshot or receipt and empty week cannot remove plan', async () => {
  const start = await readState()
  const planned = await commit({
    id: 'plan',
    expectedRevision: start.revision,
    action: { type: 'plan', today: '2026-12-20', mode: 'auto' },
  })
  const count = await db.commands.count()
  const repeated = await commit({
    id: 'repeat',
    expectedRevision: planned.revision,
    action: { type: 'plan', today: '2026-12-20', mode: 'auto' },
  })
  expect(repeated).toEqual(planned)
  expect(await db.commands.count()).toBe(count)
  await expect(
    commit({
      id: 'week',
      expectedRevision: planned.revision,
      action: {
        type: 'week',
        week: [null, null, null, null, null, null, null],
        today: '2026-12-20',
      },
    }),
  ).rejects.toThrow()
  expect(await readState()).toEqual(planned)
})

test('session edit invalidates earlier undo and leaves state intact', async () => {
  const start = await readState()
  const decided = await commit({
    id: 'c1',
    expectedRevision: start.revision,
    action: { type: 'decide', sessionId: 'mon', status: 'half', today: '2026-12-20' },
  })
  const edited = await commit({
    id: 'c2',
    expectedRevision: decided.revision,
    action: { type: 'kind', sessionId: 'mon', kind: 'sparring' },
  })
  await expect(
    commit({
      id: 'u1',
      expectedRevision: edited.revision,
      action: { type: 'undo', commandId: 'c1' },
    }),
  ).rejects.toThrow()
  expect(await readState()).toEqual(edited)
})

test('two concurrent commits with the same revision permit only one writer', async () => {
  const start = await readState()
  const results = await Promise.allSettled([
    commit({
      id: 'c1',
      expectedRevision: start.revision,
      action: { type: 'decide', sessionId: 'mon', status: 'half', today: '2026-12-20' },
    }),
    commit({
      id: 'c2',
      expectedRevision: start.revision,
      action: { type: 'decide', sessionId: 'wed', status: 'half', today: '2026-12-20' },
    }),
  ])
  expect(results.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected'])
  const rejected = results.find((x) => x.status === 'rejected')
  expect(rejected?.reason.message).toBe(errors.dataChanged)
  expect(totals(await readState()).balance).toBe(55000)
  expect(await db.commands.count()).toBe(1)
})

test.each(['new', 'payment'])('rejects future transfer for %s', async (paymentId) => {
  const before = await readState()
  const action = {
    type: 'payment',
    today: '2026-12-20',
    day: '2026-12-21',
    paymentId,
    amount: 500,
  } as const
  await expect(
    commit({ id: 'future', expectedRevision: before.revision, action }),
  ).rejects.toThrow(errors.futurePayment)
  expect(await readState()).toEqual(before)
})

test.each(['write', 'restore', 'undo'])(
  'rejects unsafe revision on %s',
  async (operation) => {
    const expectedRevision = Number.MAX_SAFE_INTEGER
    await db.snapshots.put({
      id: 'rounds',
      state: { ...sample(), revision: expectedRevision - 1 },
    })
    const before = await commit({
      id: 'decision',
      expectedRevision: expectedRevision - 1,
      action: { type: 'decide', sessionId: 'mon', status: 'half', today: '2026-12-20' },
    })
    const result =
      operation === 'restore'
        ? replaceState(sample(), expectedRevision)
        : commit({
            id: 'overflow',
            expectedRevision,
            action:
              operation === 'undo'
                ? { type: 'undo', commandId: 'decision' }
                : { type: 'theme', theme: 'dark' },
          })
    await expect(result).rejects.toThrow(errors.revisionLimit)
    expect(await readState()).toEqual(before)
    expect(await db.commands.count()).toBe(1)
  },
)

test.each([
  ['mon', 'plan', 10000, 0],
  ['sun', 'plan', 6000, 0],
  ['mon', 'attended', 0, 10000],
  ['sun', 'attended', 0, 6000],
  ['mon', 'half', 0, 5000],
  ['sun', 'half', 0, 3000],
  ['mon', 'cancelled', 0, 0],
  ['mon', 'missed', 0, 0],
] as const)(
  'deletes %s (%s) and restores it exactly once',
  async (sessionId, status, released, refunded) => {
    const start = await readState()
    const before = await commit({
      id: 'decision',
      expectedRevision: start.revision,
      action: { type: 'decide', sessionId, status, today: '2026-12-27' },
    })
    const deletion: Command = {
      id: 'delete',
      expectedRevision: before.revision,
      action: { type: 'deleteSession', sessionId },
    }
    const after = await commit(deletion)
    expect(after.sessions).toEqual(before.sessions.filter((x) => x.id !== sessionId))
    expect(after.payments).toEqual(before.payments)
    expect(history(after).some((x) => x.id === sessionId)).toBe(false)
    expect(totals(after).balance).toBe(totals(before).balance + refunded)
    expect(totals(after).reserve).toBe(totals(before).reserve - released)
    expect(await commit(deletion)).toEqual(after)
    await expect(
      commit({ ...deletion, id: 'repeat', expectedRevision: after.revision }),
    ).rejects.toThrow(errors.sessionNotFound)

    const undo: Command = {
      id: 'undo',
      expectedRevision: after.revision,
      action: { type: 'undo', commandId: 'delete' },
    }
    const restored = await commit(undo)
    expect(restored.sessions).toEqual(
      before.sessions.map((x) =>
        x.id === sessionId ? { ...x, revision: restored.revision } : x,
      ),
    )
    expect(totals(restored)).toEqual(totals(before))
    expect(report(restored, '2026-12')).toEqual(report(before, '2026-12'))
    expect(await commit(undo)).toEqual(restored)
    await expect(
      commit({ ...undo, id: 'again', expectedRevision: restored.revision }),
    ).rejects.toThrow(errors.sessionChanged)
  },
)

test.each(['replan', 'restore'])('cannot undo a deletion after %s', async (mode) => {
  const before = await readState()
  const removed = await commit({
    id: 'delete',
    expectedRevision: before.revision,
    action: { type: 'deleteSession', sessionId: 'mon' },
  })
  const updated =
    mode === 'replan'
      ? await commit({
          id: 'plan',
          expectedRevision: removed.revision,
          action: { type: 'plan', today: '2026-12-21', mode: 'auto' },
        })
      : await replaceState(removed, removed.revision)
  await expect(
    commit({
      id: 'undo',
      expectedRevision: updated.revision,
      action: { type: 'undo', commandId: 'delete' },
    }),
  ).rejects.toThrow(errors.sessionChanged)
  expect(await readState()).toEqual(updated)
})

const today = '2026-12-20'
const additions = [
  { type: 'plan', mode: 'auto', today },
  { type: 'plan', mode: { start: today, count: 2 }, today },
  { type: 'plan', mode: { start: today, months: 1 }, today, allowShortfall: true },
  { type: 'add', today, day: today, kind: 'individual', attended: true },
] as const

test.each(additions.map((action) => [action] as const))(
  'undo only the sessions added by %j',
  async (action) => {
    const before = await readState()
    const after = await commit({
      id: 'create',
      expectedRevision: before.revision,
      action,
    })
    expect(after.sessions.length).toBeGreaterThan(before.sessions.length)
    const restored = await commit({
      id: 'undo',
      expectedRevision: after.revision,
      action: { type: 'undo', commandId: 'create' },
    })
    expect(restored).toEqual({ ...before, revision: after.revision + 1 })
    await expect(
      commit({
        id: 'repeat',
        expectedRevision: restored.revision,
        action: { type: 'undo', commandId: 'create' },
      }),
    ).rejects.toThrow(errors.sessionChanged)
  },
)

test('undo of a plan cannot erase a newer visit', async () => {
  const before = await readState()
  const after = await commit({
    id: 'create',
    expectedRevision: before.revision,
    action: additions[0],
  })
  const visited = await commit({
    id: 'visit',
    expectedRevision: after.revision,
    action: {
      type: 'decide',
      sessionId: after.sessions[0].id,
      status: 'attended',
      today,
    },
  })
  await expect(
    commit({
      id: 'undo',
      expectedRevision: visited.revision,
      action: { type: 'undo', commandId: 'create' },
    }),
  ).rejects.toThrow(errors.sessionChanged)
  expect(await readState()).toEqual(visited)
})

test.each([false, true])(
  'clears only plans, including overdue sessions if requested (%s)',
  async (includePending) => {
    const seed = sample()
    const [mon, wed, fri, sun] = seed.sessions
    seed.sessions = [
      mon,
      { ...mon, id: 'past', day: '2026-12-19', status: 'attended' },
      { ...wed, source: 'manual' },
      { ...wed, id: 'fee', status: 'half', feeDay: '2026-12-23' },
      { ...fri, edited: true, day: '2026-12-26' },
      { ...fri, id: 'miss', status: 'missed' },
      sun,
      { ...sun, id: 'cancel', status: 'cancelled' },
    ]
    const before = await replaceState(seed, (await readState()).revision)
    const clear: Command = {
      id: 'clear',
      expectedRevision: before.revision,
      action: { type: 'clearPlan', today: '2026-12-23', includePending },
    }
    const cleared = await commit(clear)
    expect(cleared.sessions.map((s) => s.id)).toEqual([
      ...(includePending ? [] : ['mon']),
      'past',
      'fee',
      'miss',
      'cancel',
    ])
    expect(totals(cleared)).toMatchObject({
      balance: 45000,
      reserve: includePending ? 0 : 10000,
    })
    expect(history(cleared)).toEqual(history(before))
    expect(await commit(clear)).toEqual(cleared)
    expect(
      await commit({ ...clear, id: 'empty', expectedRevision: cleared.revision }),
    ).toEqual(cleared)
    expect(await db.commands.get('empty')).toBeUndefined()
    const action = { type: 'undo', commandId: clear.id } as const
    const restored = await commit({
      action,
      id: 'undo-clear',
      expectedRevision: cleared.revision,
    })
    expect(restored).toEqual({
      ...before,
      revision: restored.revision,
      sessions: before.sessions.map((row) =>
        cleared.sessions.some((other) => other.id === row.id)
          ? row
          : { ...row, revision: restored.revision },
      ),
    })
    await expect(
      commit({ action, id: 'repeat-clear-undo', expectedRevision: restored.revision }),
    ).rejects.toThrow(errors.sessionChanged)
  },
)

test('rolls back a failed plan reset and prevents stale restoration after replanning', async () => {
  const before = await readState()
  const clear: Command = {
    id: 'clear',
    expectedRevision: before.revision,
    action: { type: 'clearPlan', today, includePending: false },
  }
  await expect(
    commit(clear, () => {
      throw new Error('Abort')
    }),
  ).rejects.toThrow('Abort')
  expect(await readState()).toEqual(before)
  expect(await db.commands.get('clear')).toBeUndefined()
  const cleared = await commit(clear)
  const replanned = await commit({
    id: 'replan',
    expectedRevision: cleared.revision,
    action: { type: 'plan', mode: 'auto', today },
  })
  await expect(
    commit({
      id: 'undo',
      expectedRevision: replanned.revision,
      action: { type: 'undo', commandId: clear.id },
    }),
  ).rejects.toThrow(errors.sessionChanged)
  await expect(commit({ ...clear, id: 'stale' })).rejects.toThrow(errors.dataChanged)
  expect(await readState()).toEqual(replanned)
})
