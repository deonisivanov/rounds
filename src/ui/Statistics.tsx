import { report } from '../ledger/report'
import ui from '../locales/ru/ui.json'
import type { State } from '../model'
import { type Dates, Month } from './Calendar'
import { zl } from './Toast'

const plural = new Intl.PluralRules('ru')
export function quantity(n: number, visits = false) {
  const form = plural.select(n)
  const words = visits ? ui.visits : ui.sessions
  return `${n} ${words[form === 'one' ? 0 : form === 'few' ? 1 : 2]}`
}

export function Statistics({ state, ...dates }: Dates & { state: State }) {
  const month = dates.day.slice(0, 7)
  const r = report(state, month)
  const pending = state.sessions
    .filter((s) => s.status === 'plan' && s.day < dates.today && s.day.startsWith(month))
    .reduce((n, s) => n + s.price, 0)
  return (
    <div className="stack">
      <Month {...dates} />
      <section className="panel stack">
        <h2>{quantity(r.visits, true)}</h2>
        <div className="line">
          {ui.individualSessions}
          <b>{r.byKind.individual}</b>
        </div>
        <div className="line">
          {ui.sparringSessions}
          <b>{r.byKind.sparring}</b>
        </div>
      </section>
      <section className="panel stack">
        <div className="line">
          <h3>{ui.expenses}</h3>
          <h3>{zl(r.spent)}</h3>
        </div>
        <div className="line">
          <span>{ui.attendance}</span>
          <b>{zl(r.spent - r.fees)}</b>
        </div>
        <div className="line">
          <span>{ui.paidCancellations}</span>
          <b>{zl(r.fees)}</b>
        </div>
        <div className="item">
          <span>{ui.payments}</span>
          <b className="link">{zl(r.payments)}</b>
        </div>
      </section>
      <section className="panel stack">
        <div className="line">
          <h3>{ui.plan}</h3>
          <h3>{zl(r.plan)}</h3>
        </div>
        <div className="line">
          <span>{ui.pendingCount}</span>
          <b>{zl(pending)}</b>
        </div>
      </section>
    </div>
  )
}
