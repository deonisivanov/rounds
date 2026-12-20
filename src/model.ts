export type Day = string
export type Money = number
export type Kind = 'individual' | 'sparring'
export type Status = 'plan' | 'attended' | 'missed' | 'cancelled' | 'half'
export type Week = [
  Kind | null,
  Kind | null,
  Kind | null,
  Kind | null,
  Kind | null,
  Kind | null,
  Kind | null,
]
export type Theme = 'system' | 'light' | 'dark'

export interface Session {
  id: string
  day: Day
  kind: Kind
  price: Money
  status: Status
  originDay: Day
  source: 'auto' | 'manual'
  edited: boolean
  revision: number
  feeDay?: Day
}

export interface Payment {
  id: string
  day: Day
  amount: Money
  revision: number
}

export interface State {
  schema: 1
  revision: number
  sessions: Session[]
  payments: Payment[]
  week: Week
  theme: Theme
}

export const PRICES: Record<Kind, Money> = { individual: 10000, sparring: 6000 }
export const DEFAULT_WEEK: Week = [
  'individual',
  null,
  'individual',
  null,
  'individual',
  null,
  'sparring',
]
