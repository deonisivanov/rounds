import ui from '../locales/ru/ui.json'
import type { Day, Session, Status } from '../model'
import { dateText } from './Toast'

export function dayStatuses(sessions: Session[]) {
  const days = new Map<Day, Status[]>()
  for (const { day, status } of sessions) {
    const list = days.get(day)
    if (list) list.push(status)
    else days.set(day, [status])
  }
  return days
}

type Props = {
  date: Day
  today: Day
  selected: Day
  statuses?: Status[]
  weekday?: string
  column?: number
  select: (date: Day) => void
}

export function DayButton({
  date,
  today,
  selected,
  statuses = [],
  weekday,
  column,
  select,
}: Props) {
  const attended = statuses.includes('attended')
  const planned = statuses.includes('plan')
  const inactive = statuses.some((s) => s !== 'plan' && s !== 'attended')
  const description = statuses.map((s) =>
    s === 'plan' && date < today ? ui.pending : ui.status[s],
  )
  return (
    <button
      type="button"
      style={{ gridColumn: column }}
      className="day"
      data-attended={attended || undefined}
      data-planned={planned || undefined}
      aria-label={
        weekday ? dateText(date, 'long') : `${dateText(date)} ${date.slice(0, 4)}`
      }
      aria-description={description.join(', ') || undefined}
      aria-current={date === today ? 'date' : undefined}
      aria-pressed={selected === date}
      onClick={() => select(date)}
    >
      {weekday}
      <b>
        {Number(date.slice(-2))}
        {statuses.length > 0 && (
          <span className="day-marks" aria-hidden="true">
            {attended && (
              <svg
                aria-hidden="true"
                width="14"
                height="10"
                viewBox="0 0 14 10"
                fill="none"
              >
                <path
                  d="M2 5l3 3 7-6"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
            {planned && <i className="plan-dot" />}
            {inactive && <i className="inactive-dash" />}
          </span>
        )}
      </b>
    </button>
  )
}
