import path from 'node:path'
import { pathToFileURL } from 'node:url'

import type { LiteConfig } from '../config/env'

function buildModuleUrl(...segments: string[]): string {
  return pathToFileURL(path.resolve(process.cwd(), ...segments)).href
}

export function getNextRunAt(now: Date, runAt: string): Date {
  const [hour, minute] = runAt.split(':').map((part) => Number.parseInt(part, 10))
  const next = new Date(now)
  next.setHours(hour, minute, 0, 0)

  if (next.getTime() <= now.getTime()) {
    next.setDate(next.getDate() + 1)
  }

  return next
}

export async function runDaily(
  config: LiteConfig,
  deps: {
    runReadOnce?: (config: LiteConfig) => Promise<unknown>
    sleep?: (ms: number) => Promise<void>
  } = {}
): Promise<void> {
  const runReadOnce =
    deps.runReadOnce ??
    (async (runtimeConfig: LiteConfig) => {
      const readOnceModule = (await import(buildModuleUrl('src', 'reader', 'read-once.ts'))) as {
        runReadOnce: (config: LiteConfig) => Promise<unknown>
      }
      return readOnceModule.runReadOnce(runtimeConfig)
    })
  const sleep =
    deps.sleep ?? (async (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)))

  while (true) {
    const nextRunAt = getNextRunAt(new Date(), config.runAt)
    console.log(`Next LinuxDo lite run at ${nextRunAt.toISOString()}`)
    await sleep(Math.max(0, nextRunAt.getTime() - Date.now()))
    await runReadOnce(config)
  }
}
