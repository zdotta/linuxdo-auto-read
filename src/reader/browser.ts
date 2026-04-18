import { chromium, type Browser, type BrowserContext, type Page } from 'playwright'

import type { LiteConfig } from '../config/env'
import type { LatestTopicCandidate } from './latest-topics'

export type ReaderPageHandle = {
  browser: Browser
  context: BrowserContext
  page: Page
}

export async function openLatestPage(config: LiteConfig): Promise<ReaderPageHandle> {
  const browser = await chromium.launch({ headless: config.playwrightHeadless })
  const context = await browser.newContext({
    storageState: config.sessionFile,
    viewport: { width: 1440, height: 900 },
  })
  const page = await context.newPage()
  await page.goto(`${config.baseUrl}/latest`, { waitUntil: 'domcontentloaded' })
  await page.locator('.topic-list-body').waitFor({ state: 'visible', timeout: 15000 })
  return { browser, context, page }
}

export async function closeLatestPage(handle: ReaderPageHandle): Promise<void> {
  await handle.browser.close()
}

export async function readTopic(
  page: Page,
  candidate: LatestTopicCandidate
): Promise<{ status: 'finished' | 'skipped' }> {
  await page.goto(candidate.href, { waitUntil: 'domcontentloaded' })
  await page.locator('.post-stream').waitFor({ state: 'visible', timeout: 15000 })

  let stableBottomCount = 0
  let iterations = 0

  while (stableBottomCount < 3 && iterations < 40) {
    const previous = await page.evaluate(() => ({
      top: Math.floor(window.scrollY),
      height: Math.floor(document.body.scrollHeight),
    }))
    await page.evaluate(() => window.scrollBy(0, Math.floor(window.innerHeight * 0.85)))
    await page.waitForTimeout(1200)
    const next = await page.evaluate(() => ({
      top: Math.floor(window.scrollY),
      height: Math.floor(document.body.scrollHeight),
    }))

    stableBottomCount =
      previous.top === next.top && previous.height === next.height ? stableBottomCount + 1 : 0
    iterations += 1
  }

  return { status: 'finished' }
}
