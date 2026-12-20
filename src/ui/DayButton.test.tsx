// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import ui from '../locales/ru/ui.json'
import { sample } from '../test/fixtures'
import { DayButton, dayStatuses } from './DayButton'

afterEach(cleanup)

const props = {
  date: '2026-12-20',
  selected: '2026-12-20',
  today: '2026-12-20',
  select: vi.fn(),
}

it('keeps the selected date and replaces its plan dot after attendance', () => {
  const { getByRole, rerender } = render(<DayButton {...props} statuses={['plan']} />)
  const day = getByRole('button', { pressed: true })
  expect(day).toHaveAccessibleDescription(ui.status.plan)
  expect(day.querySelector('.plan-dot')).toBeVisible()
  rerender(<DayButton {...props} statuses={['attended']} />)
  expect(day).toHaveAccessibleDescription(ui.status.attended)
  expect(day.querySelector('.plan-dot')).toBeNull()
  expect(day.querySelector('svg')).toBeVisible()
})

it('preserves distinct marks and describes overdue plans on a shared day', () => {
  const session = sample().sessions[0]
  const marks = dayStatuses([
    session,
    { ...session, id: 'other', status: 'cancelled' },
    { ...session, id: 'third', status: 'attended' },
  ])
  const { getByRole } = render(
    <DayButton
      {...props}
      date={session.day}
      today="2026-12-22"
      statuses={marks.get(session.day)}
      weekday={ui.weekdays[0]}
    />,
  )
  const day = getByRole('button')
  expect(day).toHaveAccessibleDescription(
    [ui.pending, ui.status.cancelled, ui.status.attended].join(', '),
  )
  expect(day.querySelector('.inactive-dash')).toBeVisible()
  expect(day.querySelector('.plan-dot')).toBeVisible()
  expect(day.querySelector('svg')).toBeVisible()
})
