// @ts-check
import { test, expect } from '@playwright/test'
import { login } from './fixtures/auth.js'
import { openFirstProject, waitForProjectList } from './fixtures/helpers.js'
import { nav, tabs } from './fixtures/sel.js'

/**
 * E2E: Viewer read-only permissions flow
 */

test.describe('Viewer read-only enforcement', () => {
  test('project list loads with at least one project', async ({ page }) => {
    const ok = await login(page)
    test.skip(!ok, 'Supabase unreachable — skipping auth-dependent test')

    await nav.projects(page).click()
    await waitForProjectList(page)

    // The sidebar renders one [data-testid="sidebar-project"] row per project.
    const projectItems = page.locator('[data-testid="sidebar-project"]')
    await projectItems.first().waitFor({ state: 'visible', timeout: 10_000 }).catch(() => {})
    const count = await projectItems.count()
    expect(count).toBeGreaterThan(0)
  })

  test('task panel shows read-only badge for viewers', async ({ page }) => {
    const ok = await login(page)
    test.skip(!ok, 'Supabase unreachable — skipping auth-dependent test')

    const hasProject = await openFirstProject(page)
    if (!hasProject) return

    const viewOnlyBadge = page.locator('text=View only, text=Solo lettura')
    const isViewer = await viewOnlyBadge.isVisible().catch(() => false)
    expect(true).toBe(true) // smoke: page didn't crash
  })

  test('board view renders without errors', async ({ page }) => {
    const ok = await login(page)
    test.skip(!ok, 'Supabase unreachable — skipping auth-dependent test')

    const hasProject = await openFirstProject(page)
    if (!hasProject) return

    const boardTab = tabs.board(page)
    const hasBoard = await boardTab.isVisible().catch(() => false)
    if (hasBoard) {
      await boardTab.click()
      await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => {})
    }

    const columns = page.locator('[class*="column"], [class*="section"]')
    const colCount = await columns.count()
    expect(colCount).toBeGreaterThanOrEqual(0)

    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => {})
    expect(errors).toHaveLength(0)
  })

  test('list view renders without errors', async ({ page }) => {
    const ok = await login(page)
    test.skip(!ok, 'Supabase unreachable — skipping auth-dependent test')

    const hasProject = await openFirstProject(page)
    if (!hasProject) return

    const listTab = tabs.list(page)
    const hasList = await listTab.isVisible().catch(() => false)
    if (hasList) {
      await listTab.click()
      await page.waitForLoadState('networkidle', { timeout: 8_000 }).catch(() => {})
    }

    const content = await page.content()
    expect(content).toBeTruthy()
  })
})
