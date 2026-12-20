import fc from 'fast-check'
import { expect, test } from 'vitest'
import { sample } from '../test/fixtures'
import { decide } from './actions'
import { totals } from './money'
import { history, report } from './report'

test('applies only the latest decision in arbitrary sequences', () => {
  fc.assert(
    fc.property(
      fc.array(fc.constantFrom('missed', 'half', 'attended', 'plan')),
      (actions) => {
        const s = actions.reduce((a, t) => decide(a, 'mon', t, '2026-12-23'), sample())
        const last = actions.at(-1)
        const cost = last === 'half' ? 5000 : last === 'attended' ? 10000 : 0
        expect(totals(s).balance).toBe(60000 - cost)
        expect(
          history(s)
            .filter((row) => row.id === 'mon')
            .map((row) => row.amount),
        ).toEqual(cost ? [-cost] : [])
        expect(report(s, '2026-12').spent).toBe(cost)
      },
    ),
    { numRuns: 2000 },
  )
})
