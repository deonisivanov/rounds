import { useState } from 'react'
import { parseAmount } from '../ledger/money'
import { history } from '../ledger/report'
import ui from '../locales/ru/ui.json'
import type { Payment, State } from '../model'
import type { EditorProps } from './App'
import { Sheet } from './DecisionSheet'
import { kindName } from './Home'
import { dateText, useWrite, zl } from './Toast'

const fullDate = (d: string) => `${dateText(d)} ${d.slice(0, 4)}`
export function Payments({
  state,
  pay,
  edit,
}: {
  state: State
  pay: (p?: Payment) => void
  edit: (id: string) => void
}) {
  const rows = history(state)
  return (
    <>
      <div className="line">
        <h2>{ui.history}</h2>
        <button type="button" className="primary add" onClick={() => pay()}>
          {ui.topUp}
        </button>
      </div>
      {!rows.length && <p className="muted">{ui.emptyHistory}</p>}
      {rows.map((r) => (
        <div key={r.id} className="item">
          <button
            type="button"
            className="row-body"
            onClick={() =>
              r.type === 'payment'
                ? pay(state.payments.find((p) => p.id === r.id))
                : edit(r.id)
            }
          >
            <span>
              {r.type === 'payment'
                ? ui.payment
                : r.type === 'half'
                  ? `${ui.cancellationFee} ${kindName[r.kind]}`
                  : kindName[r.kind]}
              <small>
                {fullDate(r.day)}
                {r.type === 'half' && ` ${ui.sessionDateLabel} ${fullDate(r.sessionDay)}`}
              </small>
            </span>
            <b className={r.type === 'payment' ? 'link' : ''}>
              {r.amount > 0 ? '+' : ''}
              {zl(r.amount)}
            </b>
          </button>
        </div>
      ))}
    </>
  )
}

export function PaymentForm({
  payment,
  state,
  today,
  close,
  saved,
}: EditorProps & { payment?: Payment }) {
  const [day, setDay] = useState(payment?.day ?? today)
  const [amount, setAmount] = useState(
    payment ? zl(payment.amount).slice(0, -3).replaceAll(' ', '') : '',
  )
  const [deleting, setDeleting] = useState(false)
  const [invalid, setInvalid] = useState('')
  const { run, error, busy } = useWrite()
  return (
    <Sheet
      title={deleting ? ui.deletePayment : payment ? ui.editAmount : ui.payment}
      onClose={() => {
        if (!busy) close()
      }}
    >
      {deleting && payment ? (
        <>
          <p>
            {fullDate(payment.day)} · {zl(payment.amount)}
            {ui.keepSessions}
          </p>
          <button
            type="button"
            className="secondary danger"
            disabled={busy}
            onClick={() =>
              run(
                { type: 'deletePayment', paymentId: payment.id },
                state.revision,
                saved,
                ui.paymentDeleted,
              )
            }
          >
            {ui.confirmDelete}
          </button>
          <button type="button" disabled={busy} onClick={() => setDeleting(false)}>
            {ui.back}
          </button>
        </>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            try {
              const value = parseAmount(amount)
              setInvalid('')
              void run(
                {
                  type: 'payment',
                  today,
                  paymentId: payment?.id ?? crypto.randomUUID(),
                  amount: value,
                  day,
                },
                state.revision,
                saved,
                ui.paymentSaved,
              )
            } catch {
              setInvalid(ui.invalidAmount)
            }
          }}
        >
          <label>
            {ui.amount}
            <input
              required
              inputMode="decimal"
              placeholder="0,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label>
            {ui.paymentDate}
            <input
              type="date"
              max={today}
              required
              value={day}
              onChange={(e) => setDay(e.target.value)}
            />
          </label>
          {invalid && <p role="alert">{invalid}</p>}
          <button type="submit" disabled={busy} className="primary">
            {ui.save}
          </button>
          {payment && (
            <button
              type="button"
              className="danger"
              disabled={busy}
              onClick={() => setDeleting(true)}
            >
              {ui.remove}
            </button>
          )}
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </Sheet>
  )
}
