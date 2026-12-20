# Prototype regression coverage

Numbers follow the original Rounds.test.cjs order. Paths are relative to src.

| ID  | Scenario                                                              | Test suites                                               |
| --- | --------------------------------------------------------------------- | --------------------------------------------------------- |
| 1   | 1000 zł buys ten sessions without duplicates                          | schedule/plan.test.ts                                     |
| 2   | Attendance, undo and future attendance rejection                      | ledger/actions.test.ts, ui/Home.test.tsx, data/db.test.ts |
| 3   | Insufficient funds for the first session                              | ui/App.test.tsx                                           |
| 4   | Debt from manual attendance                                           | ui/App.test.tsx                                           |
| 5   | Occupied dates, moves and cancellations                               | schedule/plan.test.ts, ui/Home.test.tsx                   |
| 6   | Schedule changes preserve history and manual sessions                 | ui/App.test.tsx                                           |
| 7   | Reload with payment history and fractional amounts                    | ui/App.test.tsx                                           |
| 8   | Correct the session type                                              | ledger/actions.test.ts, ui/App.test.tsx                   |
| 9   | Calendar boundaries, ordering and reports                             | schedule/plan.test.ts, ledger/actions.test.ts             |
| 10  | Low-cost week and refunds                                             | ui/App.test.tsx                                           |
| 11  | Exact funds and one grosz short                                       | ui/App.test.tsx                                           |
| 12  | Decimal input, errors and payment CRUD                                | ledger/money.test.ts, ui/App.test.tsx                     |
| 13  | New week, cancelled dates and empty schedule                          | ui/App.test.tsx, schedule/plan.test.ts, data/db.test.ts   |
| 14  | Manual series with zero balance                                       | ui/App.test.tsx                                           |
| 15  | Repeated planning and both planning controls                          | ui/App.test.tsx, data/db.test.ts                          |
| 16  | Disable unaffordable actions                                          | ui/App.test.tsx                                           |
| 17  | Double payment submission                                             | ui/App.test.tsx                                           |
| 18  | Sunday start with 300 zł reserves 260, leaves 40 and requires 60 more | ui/App.test.tsx                                           |
| 19  | Stale payment form                                                    | ui/App.test.tsx, data/db.test.ts                          |
| 20  | Select a date across months                                           | ui/App.test.tsx                                           |
| 21  | Attend today, change the type and undo attendance                     | ui/App.test.tsx                                           |
| 22  | Weekly cost versus forecast                                           | ui/App.test.tsx                                           |
| 23  | End date, count, amount and readiness                                 | ui/App.test.tsx                                           |
| 24  | Manual plan without payment                                           | ui/App.test.tsx                                           |

Unresolved sessions retain their reserves. Manual shortfalls require confirmation. Half fees count as expenses in the decision month without adding visits. The tab integration test covers correcting a paid cancellation to a free one.
