import Dexie, { type Table } from 'dexie'
import { totals } from '../ledger/money'
import errors from '../locales/ru/domain.json'
import type { Session, State } from '../model'
import {
  applyAction,
  type Command,
  initialState,
  nextRevision,
  type Undo,
  undoSession,
} from './commands'

interface Snapshot {
  id: 'rounds'
  state: State
}
interface Receipt {
  id: string
  undo?: Undo
  addedRevision?: number
  clearedPlan?: { revision: number; rows: { index: number; session: Session }[] }
}
class RoundsDB extends Dexie {
  snapshots!: Table<Snapshot, string>
  commands!: Table<Receipt, string>
  constructor() {
    super('rounds')
    this.version(1).stores({ snapshots: 'id', commands: 'id' })
  }
}
export const db = new RoundsDB()
export async function readState(): Promise<State> {
  return (await db.snapshots.get('rounds'))?.state ?? initialState()
}
export async function commit(cmd: Command, beforeCommit?: () => void): Promise<State> {
  return db.transaction('rw', db.snapshots, db.commands, async () => {
    const s = await readState()
    if (await db.commands.get(cmd.id)) return s
    if (cmd.expectedRevision !== s.revision) throw new Error(errors.dataChanged)
    let next: State
    const receipt: Receipt = { id: cmd.id }
    const action = cmd.action
    if (action.type === 'undo') {
      const prior = await db.commands.get(action.commandId)
      if (prior?.clearedPlan) {
        const { revision: clearedRevision, rows } = prior.clearedPlan
        if (s.revision !== clearedRevision) throw new Error(errors.sessionChanged)
        const revision = nextRevision(s)
        // Fill removed positions in one pass, preserving the order of same-day records.
        const removed = new Map(rows.map(({ index, session }) => [index, session]))
        let kept = 0
        const sessions = Array.from(
          { length: s.sessions.length + rows.length },
          (_, index) => {
            const session = removed.get(index)
            return session ? { ...session, revision } : s.sessions[kept++]
          },
        )
        next = { ...s, sessions, revision }
        totals(next)
      } else if (prior?.addedRevision !== undefined) {
        if (s.revision !== prior.addedRevision) throw new Error(errors.sessionChanged)
        // Only append-only commands can use this receipt. Existing rows keep their revision.
        const sessions = s.sessions.filter((x) => x.revision !== prior.addedRevision)
        next = { ...s, sessions, revision: nextRevision(s) }
        totals(next)
      } else {
        if (!prior?.undo) throw new Error(errors.undoUnavailable)
        next = undoSession(s, prior.undo)
      }
    } else {
      next = applyAction(s, action)
      if (next === s) return s
      if (action.type === 'clearPlan') {
        const retained = new Set(next.sessions.map((session) => session.id))
        const rows = s.sessions.flatMap((session, index) =>
          retained.has(session.id) ? [] : [{ index, session }],
        )
        receipt.clearedPlan = { revision: next.revision, rows }
      } else if ('sessionId' in action) {
        const index = s.sessions.findIndex((x) => x.id === action.sessionId)
        const before = s.sessions[index]
        if (!before) throw new Error(errors.sessionNotFound)
        receipt.undo = { before, revision: next.revision }
        if (action.type === 'deleteSession') receipt.undo.deletedIndex = index
      } else if (
        action.type === 'add' ||
        (action.type === 'plan' && action.mode !== 'rebuild')
      ) {
        receipt.addedRevision = next.revision
      }
    }
    await db.snapshots.put({ id: 'rounds', state: next })
    await db.commands.add(receipt)
    beforeCommit?.()
    return next
  })
}
export async function replaceState(
  state: State,
  expectedRevision: number,
): Promise<State> {
  return db.transaction('rw', db.snapshots, db.commands, async () => {
    const s = await readState()
    if (s.revision !== expectedRevision) throw new Error(errors.dataChanged)
    const revision = nextRevision(s)
    const next = {
      ...state,
      revision,
      sessions: state.sessions.map((x) => ({ ...x, revision })),
      payments: state.payments.map((x) => ({ ...x, revision })),
    }
    totals(next)
    await db.snapshots.put({ id: 'rounds', state: next })
    return next
  })
}
