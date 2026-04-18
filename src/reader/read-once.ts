import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Page } from 'playwright'

import type { LiteConfig } from '../config/env'
import type { AuthSummary } from '../auth/auth-manager'
import type { LatestTopicCandidate } from './latest-topics'
import type { ReaderPageHandle } from './browser'

type RunReadOnceDeps = {
  ensureAuthenticated?: (config: LiteConfig) => Promise<AuthSummary>
  openLatestPage?: (config: LiteConfig) => Promise<ReaderPageHandle | Record<string, unknown>>
  closeLatestPage?: (handle: ReaderPageHandle | Record<string, unknown>) => Promise<void>
  collectLatestTopicCandidates?: (page: Page | Record<string, unknown>) => Promise<LatestTopicCandidate[]>
  readTopic?: (
    page: Page | Record<string, unknown>,
    candidate: LatestTopicCandidate
  ) => Promise<{ status: 'finished' | 'skipped' }>
  loadRecentTopicIds?: (dataDir: string) => string[]
  recordRecentTopicId?: (dataDir: string, current: string[], topicId: string) => string[]
  appendRunHistory?: (
    dataDir: string,
    input: { startedAt: Date; endedAt: Date; readCount: number; exitReason: string }
  ) => void
  sleep?: (ms: number) => Promise<void>
}

function buildModuleUrl(...segments: string[]): string {
  return pathToFileURL(path.resolve(process.cwd(), ...segments)).href
}

export async function runReadOnce(
  config: LiteConfig,
  deps: RunReadOnceDeps = {}
): Promise<{ status: 'completed' | 'partial'; readCount: number; authMethod: string; reason?: string }> {
  const startedAt = new Date()

  const authManagerModule = (await import(buildModuleUrl('src', 'auth', 'auth-manager.ts'))) as {
    ensureAuthenticated: (config: LiteConfig) => Promise<AuthSummary>
  }
  const latestTopicsModule = (await import(buildModuleUrl('src', 'reader', 'latest-topics.ts'))) as {
    buildReadableTopicQueue: (
      rows: LatestTopicCandidate[],
      input?: { consumedTopicIds?: string[]; recentTopicIds?: string[] }
    ) => LatestTopicCandidate[]
    collectLatestTopicCandidates: (page: Page) => Promise<LatestTopicCandidate[]>
  }
  const progressHistoryModule = (await import(
    buildModuleUrl('src', 'reader', 'progress-history.ts')
  )) as {
    appendRunHistory: (
      dataDir: string,
      input: { startedAt: Date; endedAt: Date; readCount: number; exitReason: string }
    ) => void
    loadRecentTopicIds: (dataDir: string) => string[]
    recordRecentTopicId: (dataDir: string, current: string[], topicId: string) => string[]
  }
  const browserModule = (await import(buildModuleUrl('src', 'reader', 'browser.ts'))) as {
    closeLatestPage: (handle: ReaderPageHandle) => Promise<void>
    openLatestPage: (config: LiteConfig) => Promise<ReaderPageHandle>
    readTopic: (
      page: Page,
      candidate: LatestTopicCandidate
    ) => Promise<{ status: 'finished' | 'skipped' }>
  }

  const ensureAuthenticated = deps.ensureAuthenticated ?? authManagerModule.ensureAuthenticated
  const openLatestPage = deps.openLatestPage ?? browserModule.openLatestPage
  const closeLatestPage = deps.closeLatestPage ?? browserModule.closeLatestPage
  const collectLatestTopicCandidates =
    deps.collectLatestTopicCandidates ?? latestTopicsModule.collectLatestTopicCandidates
  const readTopic = deps.readTopic ?? browserModule.readTopic
  const buildReadableTopicQueue = latestTopicsModule.buildReadableTopicQueue
  const loadRecentTopicIds = deps.loadRecentTopicIds ?? progressHistoryModule.loadRecentTopicIds
  const recordRecentTopicId = deps.recordRecentTopicId ?? progressHistoryModule.recordRecentTopicId
  const appendRunHistory = deps.appendRunHistory ?? progressHistoryModule.appendRunHistory
  const sleep =
    deps.sleep ?? (async (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)))

  const auth = await ensureAuthenticated(config)
  const consumed = new Set<string>()
  let recentTopicIds = loadRecentTopicIds(config.dataDir)
  let readCount = 0
  let emptyQueueRetries = 0
  const handle = await openLatestPage(config)

  try {
    const page = ((handle as ReaderPageHandle).page ?? handle) as Page

    while (readCount < config.readCount) {
      const rows = await collectLatestTopicCandidates(page)
      const queue = buildReadableTopicQueue(rows, {
        consumedTopicIds: Array.from(consumed),
        recentTopicIds,
      })

      if (queue.length === 0) {
        emptyQueueRetries += 1
        if (emptyQueueRetries > config.emptyQueueRetryLimit) {
          appendRunHistory(config.dataDir, {
            startedAt,
            endedAt: new Date(),
            readCount,
            exitReason: 'empty-queue-limit',
          })
          return {
            status: 'partial',
            readCount,
            authMethod: auth.method,
            reason: 'empty-queue-limit',
          }
        }

        await sleep(config.emptyQueueRetryDelayMs)
        continue
      }

      emptyQueueRetries = 0

      for (const candidate of queue) {
        if (readCount >= config.readCount) break
        consumed.add(candidate.topicId)
        const outcome = await readTopic(page, candidate)
        recentTopicIds = recordRecentTopicId(config.dataDir, recentTopicIds, candidate.topicId)
        if (outcome.status === 'finished') {
          readCount += 1
        }
      }
    }

    appendRunHistory(config.dataDir, {
      startedAt,
      endedAt: new Date(),
      readCount,
      exitReason: 'target-reached',
    })
    return {
      status: 'completed',
      readCount,
      authMethod: auth.method,
    }
  } finally {
    await closeLatestPage(handle as ReaderPageHandle)
  }
}
