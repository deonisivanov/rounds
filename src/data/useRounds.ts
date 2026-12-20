import { useLiveQuery } from 'dexie-react-hooks'
import type { State } from '../model'
import { readState } from './db'

export function useRounds(): State | undefined {
  return useLiveQuery(readState)
}
