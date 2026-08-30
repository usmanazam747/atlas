import { expect, test, type Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'

/**
 * One pass through the whole product: sign in, create an issue, drag it across
 * the board, comment on it, then complete the sprint and confirm unfinished
 * work came back to the backlog.
 *
 * The database is reset first so issue keys and counts are deterministic.
 */
test.beforeAll(() => {
  execFileSync('supabase', ['db', 'reset'], { stdio: 'ignore', timeout: 180_000 })
})

async function signIn(page: Page, email: string) {
  await page.goto('/')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('password123')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Board' })).toBeVisible()
}

/**
 * dnd-kit arms its pointer sensor only after a move past the activation
 * distance and then tracks each pointermove, so the gesture needs real
 * intermediate steps — a single jump from source to target is ignored.
 */
async function dragCard(page: Page, cardKey: string, targetColumn: string) {
  const card = page.locator(`[data-issue-key="${cardKey}"]`)
  const target = page.getByTestId(`column-${targetColumn}`)
  await card.scrollIntoViewIfNeeded()

  const from = await card.boundingBox()
  const to = await target.boundingBox()
  if (!from || !to) throw new Error('card or column not visible')

  const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 }
  const end = { x: to.x + to.width / 2, y: to.y + 120 }

  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  for (let i = 1; i <= 10; i++) {
    await page.mouse.move(
      start.x + ((end.x - start.x) * i) / 10,
      start.y + ((end.y - start.y) * i) / 10,
      { steps: 2 },
    )
  }
  await page.mouse.up()
}

test('sign in, create, drag, comment, complete sprint with carry-over', async ({ page }) => {
  await signIn(page, 'alice@atlas.test')

  await expect(page.getByText('Atlas Labs / Atlas Platform')).toBeVisible()
  await expect(page.getByText('Sprint 1')).toBeVisible()

  // --- create -------------------------------------------------------------
  await page.getByRole('button', { name: 'New issue' }).click()
  await page.getByLabel('Title').fill('End to end smoke issue')
  await page.getByLabel('Story points').fill('3')
  await page.getByRole('button', { name: 'Create issue' }).click()

  const created = page.locator('[data-issue-key="ATL-27"]')
  await expect(created).toBeVisible()
  await expect(created).toHaveAttribute('data-status', 'todo')

  // --- drag ---------------------------------------------------------------
  await dragCard(page, 'ATL-27', 'in_progress')
  await expect(created).toHaveAttribute('data-status', 'in_progress')

  // Survives a reload, i.e. it was persisted rather than only moved on screen.
  await page.reload()
  await expect(page.locator('[data-issue-key="ATL-27"]')).toHaveAttribute(
    'data-status',
    'in_progress',
  )

  // --- comment ------------------------------------------------------------
  await page.locator('[data-issue-key="ATL-27"] [role="button"]').click()
  const panel = page.getByRole('complementary', { name: 'Issue ATL-27' })
  await expect(panel).toBeVisible()
  await expect(panel.getByText('No comments yet.')).toBeVisible()

  await panel.getByLabel('Add a comment').fill('Verified end to end.')
  await panel.getByRole('button', { name: 'Comment' }).click()
  await expect(panel.getByText('Verified end to end.')).toBeVisible()

  // The activity feed is trigger-written, so creation is recorded without the
  // client having logged anything.
  await expect(panel.getByText('created this issue')).toBeVisible()
  await panel.getByRole('button', { name: 'Close' }).click()

  // --- complete the sprint ------------------------------------------------
  const backlogBefore = await backlogCount(page)

  await page.getByRole('link', { name: 'Board' }).click()
  await page.getByRole('button', { name: 'Complete sprint' }).click()
  await expect(page.getByTestId('sprint-notice')).toContainText('returned to the backlog')

  // Unfinished work came back; the three Done issues stayed with the sprint.
  await expect(page.getByText('No active sprint')).toBeVisible()
  expect(await backlogCount(page)).toBeGreaterThan(backlogBefore)
  await expect(page.locator('[data-issue-key="ATL-27"]')).toBeVisible()
})

async function backlogCount(page: Page): Promise<number> {
  await page.getByRole('link', { name: 'Backlog' }).click()
  await expect(page.getByRole('heading', { name: 'Backlog' })).toBeVisible()
  return page.getByTestId('backlog-row').count()
}

test('viewer cannot modify anything', async ({ page }) => {
  await signIn(page, 'carol@atlas.test')

  await expect(page.getByText('Read-only — your role is viewer')).toBeVisible()
  await expect(page.getByRole('button', { name: 'New issue' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Complete sprint' })).toHaveCount(0)

  // The detail panel opens, but offers no comment box and no edit controls.
  await page.locator('[data-testid="issue-card"] [role="button"]').first().click()
  const panel = page.getByRole('complementary')
  await expect(panel).toBeVisible()
  await expect(panel.getByLabel('Add a comment')).toHaveCount(0)
  await expect(panel.getByRole('button', { name: 'Edit' })).toHaveCount(0)
})
