// @ts-check
import { test as setup, expect } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'fs'
import { dirname } from 'path'
import { login } from './fixtures/auth.js'

/**
 * Auth setup — logs in ONCE per run and saves the browser storage
 * (Supabase session in localStorage, already at AAL2) for every test of
 * the `auth` project to reuse.
 *
 * Why: each test used to perform its own UI login + TOTP verification
 * (~21 logins per run). Back-to-back CI runs hit Supabase's auth rate
 * limits, logins started timing out half-way through and tests failed or
 * were silently skipped. One login per run removes that whole failure mode.
 *
 * With credentials set, a failed login FAILS the run (no silent skips).
 * Without credentials (local runs with no .env.e2e) an empty state is
 * written, so auth tests keep skipping gracefully as before.
 */
export const AUTH_STATE = 'e2e/.auth/state.json'

setup('authenticate once', async ({ page }) => {
  setup.setTimeout(90_000)
  mkdirSync(dirname(AUTH_STATE), { recursive: true })

  if (!process.env.E2E_EMAIL || !process.env.E2E_PASSWORD) {
    writeFileSync(AUTH_STATE, JSON.stringify({ cookies: [], origins: [] }))
    return
  }

  const ok = await login(page)
  expect(ok, 'Login with E2E_EMAIL / E2E_PASSWORD / E2E_TOTP_SECRET failed — check the repo secrets').toBe(true)
  await page.context().storageState({ path: AUTH_STATE })
})
