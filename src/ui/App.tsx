import { useState } from 'react'
import { useRounds } from '../data/useRounds'
import ui from '../locales/ru/ui.json'
import type { Day, Payment, Session, State } from '../model'
import { Calendar, SessionActions } from './Calendar'
import { Sheet } from './DecisionSheet'
import { Home, Shell, type Tab, useToday } from './Home'
import { PaymentForm, Payments } from './Payments'
import { Planner } from './Planner'
import { Settings } from './Settings'
import { Statistics } from './Statistics'
import { type Notice, Toast } from './Toast'

export type EditorProps = {
  state: State
  today: Day
  close: () => void
  saved: (notice: Notice) => void
}

// Retain the opening revision so a concurrent write cannot silently overwrite a change.
type Form = { snapshot: State } & (
  | { type: 'settings' }
  | { type: 'payment'; payment?: Payment }
  | { type: 'session'; session: Session }
)

type ActiveEditorProps = Omit<EditorProps, 'state'> & {
  form: Form
  openDay: (day: Day) => void
}

function ActiveEditor({ form, openDay, ...handlers }: ActiveEditorProps) {
  const editor = { ...handlers, state: form.snapshot }

  switch (form.type) {
    case 'payment':
      return <PaymentForm {...editor} payment={form.payment} />
    case 'settings':
      return <Settings {...editor} />
    case 'session':
      return (
        <Sheet title={ui.editSession} onClose={handlers.close}>
          <SessionActions {...editor} session={form.session} select={openDay} />
        </Sheet>
      )
  }
}

export function App() {
  const today = useToday()
  const state = useRounds()
  const [selectedDay, selectDay] = useState<Day>()
  const [tab, setTab] = useState<Tab>('home')
  const [form, setForm] = useState<Form>()
  const [notice, setNotice] = useState<Notice>()

  if (!state) return <p role="status">{ui.loading}</p>

  function openDay(day: Day) {
    selectDay(day)
    setTab('calendar')
  }

  const openPayment = (payment?: Payment) => {
    setForm({ type: 'payment', payment, snapshot: state })
  }

  const editSession = (id: string) => {
    const session = state.sessions.find((item) => item.id === id)
    if (session) setForm({ type: 'session', session, snapshot: state })
  }

  function closeEditor() {
    setForm(undefined)
  }

  function handleSave(result: Notice) {
    closeEditor()
    setNotice(result)
  }

  const dates = { day: selectedDay ?? today, today, select: selectDay }
  const planner = <Planner {...dates} state={state} saved={setNotice} />

  return (
    <Shell
      today={today}
      tab={tab}
      onTab={setTab}
      onSettings={() => setForm({ type: 'settings', snapshot: state })}
    >
      {tab === 'home' && (
        <Home
          today={today}
          selectedDay={dates.day}
          onSelect={selectDay}
          onOpenDay={openDay}
          onNotice={setNotice}
          onPayment={() => openPayment()}
          planner={planner}
        />
      )}
      {tab === 'calendar' && (
        <Calendar {...dates} state={state} saved={setNotice}>
          {planner}
        </Calendar>
      )}
      {tab === 'payments' && (
        <Payments state={state} pay={openPayment} edit={editSession} />
      )}
      {tab === 'statistics' && <Statistics {...dates} state={state} />}

      {form && (
        <ActiveEditor
          form={form}
          today={today}
          openDay={openDay}
          close={closeEditor}
          saved={handleSave}
        />
      )}
      {notice && (
        <Toast
          key={notice.noticeId}
          {...notice}
          onClose={() =>
            setNotice((current) => (current === notice ? undefined : current))
          }
        />
      )}
    </Shell>
  )
}
