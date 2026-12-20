import { expect, type Page, test } from '@playwright/test'
import ru from '../src/test/ru.json' with { type: 'json' }

const button = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true })
async function ready(page: Page) {
  await page.goto('/')
  await expect(page.locator('link[rel=manifest]')).toHaveCount(1)
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller))
    .toBe(true)
}
test('launches offline after the first visit', async ({ page, context }) => {
  await ready(page)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText(ru.trainerBalance)).toBeVisible()
  await page.close()
  const fresh = await context.newPage()
  await fresh.goto('/')
  await expect(fresh.getByText(ru.trainerBalance)).toBeVisible()
})

test('restores two cancellations across a restart and year boundary', async ({
  page,
  context,
}, info) => {
  const click = (name: string) => button(page, name).click()
  const balance = (n: number) => expect(page.locator('.sum')).toHaveText(`${n} zł`)
  const shot = async (name: string) => {
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBe(true)
    await page.screenshot({ path: info.outputPath(`${name}.png`) })
  }
  await page.clock.setFixedTime(new Date('2026-12-20T12:00Z'))
  await ready(page)
  await context.setOffline(true)
  await click(ru.topUp)
  await page.getByLabel(ru.amount).fill('600')
  await click(ru.save)
  await balance(600)
  await click(ru.scheduleSessions)
  await expect(page.locator('.reserve')).toContainText(ru.reserved520)
  await page.clock.setFixedTime(new Date('2026-12-22T12:00Z'))
  await page.reload()
  await expect(page.getByText(ru.oneMore)).toBeVisible()
  await shot('home')
  async function skip(n: number) {
    await click(ru.missed)
    await click(`${ru.chargeCancellationPrefix + n} zł`)
  }
  await skip(30)
  await balance(570)
  await shot('toast')
  await click(ru.undo)
  await balance(600)
  await skip(30)
  await balance(570)
  await skip(50)
  await balance(520)
  await page.reload()
  await balance(520)
  await click(ru.calendar)
  await click(ru.nextMonth)
  await expect(page.getByText(ru.january2027)).toBeVisible()
  await click(ru.previousMonth)
  await click(ru.transactions)
  await expect(page.getByText(new RegExp(ru.halfFeeCancellation))).toHaveCount(2)
  for (const amount of ['+600', '−50', '−30'])
    await expect(page.getByText(`${amount} zł`, { exact: true })).toBeVisible()
  await click(ru.statistics)
  await expect(page.getByText(ru.noVisits)).toBeVisible()
  await expect(page.getByRole('heading', { name: '80 zł' })).toBeVisible()
  await click(ru.settings)
  const download = page.waitForEvent('download')
  await click(ru.downloadBackup)
  const file = await (await download).path()
  await page.getByLabel(ru.theme).selectOption('dark')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await click(ru.topUp)
  await page.getByLabel(ru.amount).fill('1')
  await click(ru.save)
  await balance(521)
  await page.reload()
  await click(ru.settings)
  await page.locator('input[type=file]').setInputFiles(file)
  await expect(page.getByText(ru.balance520)).toBeVisible()
  await click(ru.replaceData)
  await balance(520)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'system')
  await page.reload()
  await balance(520)
  await page.addStyleTag({ content: 'html {font-size:125%}' })
  await shot('large')
  expect(
    await page
      .locator('header')
      .evaluate(
        (el) =>
          el.children[0].getBoundingClientRect().right <=
          el.children[el.children.length - 1].getBoundingClientRect().left,
      ),
  ).toBe(true)
})

test('recovers from a write failure and replaces the service worker', async ({
  page,
}) => {
  await ready(page)
  await button(page, ru.topUp).click()
  const amount = page.getByLabel(ru.amount)
  await amount.fill('12,34')
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = () => {
      IDBObjectStore.prototype.put = put
      throw new DOMException('Full', 'QuotaExceededError')
    }
  })
  await button(page, ru.save).click()
  await expect(page.getByRole('alert')).toContainText(ru.retry)
  await expect(amount).toHaveValue('12,34')
  await button(page, ru.save).click()
  await expect(page.locator('.sum')).toHaveText('12,34 zł')
  await page.evaluate(() =>
    navigator.serviceWorker.register('/sw.js?v=2').then(() => true),
  )
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL))
    .toMatch(/v=2$/)
  await page.reload()
  await expect(page.locator('.sum')).toHaveText('12,34 zł')
})

test('undoes auto-planning and deletes a single session offline', async ({
  page,
  context,
}) => {
  const click = (name: string) => button(page, name).click()
  await page.clock.setFixedTime(new Date('2026-12-20T12:00Z'))
  await ready(page)
  await context.setOffline(true)
  await click(ru.topUp)
  await page.getByLabel(ru.amount).fill('600')
  await page.getByLabel(ru.paymentDate).fill('2026-12-19')
  await click(ru.save)
  const reserve = page.locator('.reserve')
  await click(ru.scheduleSessions)
  await expect(reserve).toContainText(ru.reserved520)
  await click(ru.undo)
  await expect(reserve).toContainText('600 zł')
  await expect(button(page, ru.scheduleSessions)).toBeEnabled()
  await click(ru.scheduleSessions)
  await expect(reserve).toContainText(ru.reserved520)
  await click(ru.calendar)
  await click(ru.december21)
  await click(ru.moreActions)
  await click(ru.remove)
  await click(ru.deleteSession)
  await expect(button(page, ru.moreActions)).toHaveCount(0)
  await click(ru.undo)
  await expect(button(page, ru.moreActions)).toBeVisible()
  await click(ru.moreActions)
  await click(ru.remove)
  await click(ru.deleteSession)
  await expect(button(page, ru.moreActions)).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.sum')).toHaveText('600 zł')
  await expect(reserve).toContainText('420 zł')
  await expect(reserve).toContainText('180 zł')
})

test('clears a multi-week plan after restart, undoes it and replans offline', async ({
  page,
  context,
}, info) => {
  const click = (name: string) => button(page, name).click()
  await page.clock.setFixedTime(new Date('2026-12-20T12:00Z'))
  await ready(page)
  await context.setOffline(true)
  await click(ru.topUp)
  await page.getByLabel(ru.amount).fill('2000')
  await click(ru.save)
  const reserve = page.locator('.reserve')
  await click(ru.scheduleSessions)
  await expect(button(page, ru.clearPlan)).toBeVisible()
  const original = await reserve.innerText()
  await page.reload()
  const shot = async (name: string) => {
    await expect(button(page, ru.clearPlan)).toBeVisible()
    await page.screenshot({ path: info.outputPath(`${name}.png`) })
  }
  await shot('planned-home')
  await reserve.click()
  await expect(page.getByText(ru.planBreakdown)).toBeVisible()
  await page.screenshot({ path: info.outputPath('plan-details.png') })
  await click(ru.close)
  await click(ru.calendar)
  await click(ru.december21)
  await shot('calendar')
  await click(ru.moreActions)
  await expect(button(page, ru.remove)).toBeVisible()
  await page.screenshot({ path: info.outputPath('more-actions.png') })
  await click(ru.close)
  await click(ru.clearPlan)
  const sheet = page.getByRole('dialog')
  await expect(sheet).toBeVisible()
  await page.screenshot({ path: info.outputPath('clear-plan.png') })
  await click(ru.confirmClearPlan)
  await expect(button(page, ru.clearPlan)).toHaveCount(0)
  await click(ru.undo)
  await click(ru.home)
  await expect(reserve).toHaveText(original, { useInnerText: true })
  await click(ru.clearPlan)
  await click(ru.confirmClearPlan)
  await expect(button(page, ru.clearPlan)).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.sum')).toHaveText('2 000 zł')
  await expect(reserve).toContainText(ru.zeroReserve)
  await click(ru.scheduleSessions)
  await expect(reserve).toHaveText(original, { useInnerText: true })
})

test('shows only the current five-session funding gap', async ({ page }, info) => {
  const click = (name: string) => button(page, name).click()
  await page.clock.setFixedTime(new Date('2026-12-20T12:00Z'))
  await ready(page)
  await click(ru.topUp)
  await page.getByLabel(ru.amount).fill('440')
  await click(ru.save)
  await click(ru.addManually)
  await page.getByLabel(ru.entryMode).selectOption('count')
  await page.getByLabel(ru.startDate).fill('2026-12-21')
  await page.getByLabel(ru.quantity).fill('5')
  await click(ru.addWithSurcharge)
  await expect(page.locator('.reserve')).toContainText(ru.missing20)
  await expect(page.getByText(/120 zł/)).toHaveCount(0)
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 8000 })
  await page.screenshot({ path: info.outputPath('funding-gap.png') })
  await page.locator('.reserve').click()
  await expect(page.getByRole('dialog').locator('.plan-ledger button')).toHaveCount(5)
  await page.screenshot({ path: info.outputPath('funding-breakdown.png') })
})

test('marks attended dates and restores the planned mark on undo', async ({
  page,
}, info) => {
  const click = (name: string) => button(page, name).click()
  const day = (date: number) => page.locator('.days .day').nth(date - 1)
  await page.clock.setFixedTime(new Date('2026-12-20T12:00Z'))
  await ready(page)
  await click(ru.topUp)
  await page.getByLabel(ru.amount).fill('600')
  await page.getByLabel(ru.paymentDate).fill('2026-12-19')
  await click(ru.save)
  await click(ru.scheduleSessions)
  await expect(page.locator('.reserve')).toContainText(ru.reserved520)
  await click(ru.calendar)
  await click(ru.addManually)
  await page.getByLabel(ru.sessionDate).fill('2026-12-19')
  await page.getByLabel(ru.status).selectOption('yes')
  await click(ru.addWithSurcharge)
  await expect(page.locator('.session-date')).toContainText(ru.attendedStatus)
  await day(20).click()
  await click(ru.attended)
  await expect(page.locator('.toast')).toContainText(ru.charged60)
  await expect(day(19).locator('.day-marks svg')).toBeVisible()
  await expect(day(20).locator('.day-marks svg')).toBeVisible()
  for (const date of [21, 23, 25, 27, 28]) {
    await expect(day(date).locator('.plan-dot')).toBeVisible()
  }
  await page.screenshot({ path: info.outputPath('calendar-status.png') })
  await click(ru.undo)
  await expect(day(20).locator('.day-marks svg')).toHaveCount(0)
  await expect(day(20).locator('.plan-dot')).toBeVisible()
  await expect(day(19).locator('.day-marks svg')).toBeVisible()
  await expect(page.locator('.session-date')).toContainText(ru.plannedStatus)
})
