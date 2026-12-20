import errors from '../locales/ru/domain.json'
import type { Day } from '../model'

function parse(day: Day): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(errors.invalidDate)
  const date = new Date(`${day}T00:00:00Z`)
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== day ||
    day.startsWith('0000-')
  ) {
    throw new Error(errors.invalidDate)
  }
  return date
}

function format(date: Date): Day {
  const day = date.toISOString().slice(0, 10)
  parse(day)
  return day
}

export function validateDay(day: Day): Day {
  parse(day)
  return day
}

export function addDays(day: Day, count: number): Day {
  if (!Number.isSafeInteger(count)) throw new Error(errors.invalidDayCount)
  const date = parse(day)
  date.setUTCDate(date.getUTCDate() + count)
  return format(date)
}

export function addMonth(day: Day): Day {
  const date = parse(day)
  const originalDay = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + 1)
  const last = new Date(date)
  last.setUTCMonth(last.getUTCMonth() + 1, 0)
  date.setUTCDate(Math.min(originalDay, last.getUTCDate()))
  return format(date)
}

export function weekIndex(day: Day): number {
  return (parse(day).getUTCDay() + 6) % 7
}

export function localToday(now = new Date()): Day {
  return validateDay(
    [
      String(now.getFullYear()).padStart(4, '0'),
      String(now.getMonth() + 1).padStart(2, '0'),
      String(now.getDate()).padStart(2, '0'),
    ].join('-'),
  )
}
