import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

import type { LiteConfig } from '../config/env'

export type PlaywrightLoginResult =
  | { status: 'success'; username: string | null }
  | { status: 'failure'; reason: string }

function buildModuleUrl(...segments: string[]): string {
  return pathToFileURL(path.resolve(process.cwd(), ...segments)).href
}

export async function loginWithPlaywright(config: LiteConfig): Promise<PlaywrightLoginResult> {
  if (!config.username || !config.password) {
    return { status: 'failure', reason: 'Missing LINUXDO_USERNAME or LINUXDO_PASSWORD' }
  }

  const browser = await chromium.launch({ headless: config.playwrightHeadless })

  try {
    const sessionStoreModule = (await import(buildModuleUrl('src', 'auth', 'session-store.ts'))) as {
      saveStorageState: (filePath: string, state: unknown, baseUrl: string) => unknown
    }
    const totpModule = (await import(buildModuleUrl('src', 'shared', 'totp.ts'))) as {
      getCurrentTotpToken: (config: LiteConfig) => string
    }

    const context = await browser.newContext()
    const page = await context.newPage()

    await page.goto(`${config.baseUrl}/login`, { waitUntil: 'domcontentloaded' })
    await page.locator('input[name="login"], input[name="username"]').first().fill(config.username)
    await page.locator('input[name="password"]').first().fill(config.password)
    await page.locator('button[type="submit"], form button.btn-primary').first().click()

    const otpLocator = page.locator(
      'input[name="second_factor_token"], input[name="otp"], input[autocomplete="one-time-code"]'
    )
    if (await otpLocator.first().isVisible().catch(() => false)) {
      await otpLocator.first().fill(totpModule.getCurrentTotpToken(config))
      await page.locator('button[type="submit"], form button.btn-primary').first().click()
    }

    const sessionCheck = await context.request.get(`${config.baseUrl}/session/current.json`, {
      failOnStatusCode: false,
    })
    if (sessionCheck.status() !== 200) {
      return { status: 'failure', reason: `Post-login session check returned ${sessionCheck.status()}` }
    }

    const body = (await sessionCheck.json()) as { current_user?: { username?: string } }
    sessionStoreModule.saveStorageState(config.sessionFile, await context.storageState(), config.baseUrl)
    return {
      status: 'success',
      username: body.current_user?.username ?? null,
    }
  } catch (error) {
    return {
      status: 'failure',
      reason: error instanceof Error ? error.message : String(error),
    }
  } finally {
    await browser.close()
  }
}
