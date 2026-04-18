import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { loadConfig, type LiteConfig } from './config/env'

function buildModuleUrl(...segments: string[]): string {
  return pathToFileURL(path.resolve(process.cwd(), ...segments)).href
}

async function main() {
  const config = loadConfig(process.env)
  const mode = process.argv[2] ?? (config.scheduleEnabled ? 'schedule' : 'run-once')

  if (mode === 'run-once') {
    const readOnceModule = (await import(buildModuleUrl('src', 'reader', 'read-once.ts'))) as {
      runReadOnce: (config: LiteConfig) => Promise<unknown>
    }
    return readOnceModule.runReadOnce(config)
  }

  if (mode === 'schedule') {
    const dailyModule = (await import(buildModuleUrl('src', 'scheduler', 'daily.ts'))) as {
      runDaily: (config: LiteConfig) => Promise<void>
    }
    return dailyModule.runDaily(config)
  }

  if (mode === 'auth-http') {
    const httpLoginModule = (await import(buildModuleUrl('src', 'auth', 'http-login.ts'))) as {
      loginWithHttp: (config: LiteConfig) => Promise<unknown>
    }
    return httpLoginModule.loginWithHttp(config)
  }

  if (mode === 'auth-playwright') {
    const playwrightLoginModule = (await import(
      buildModuleUrl('src', 'auth', 'playwright-login.ts')
    )) as {
      loginWithPlaywright: (config: LiteConfig) => Promise<unknown>
    }
    return playwrightLoginModule.loginWithPlaywright(config)
  }

  throw new Error(`Unknown lite mode: ${mode}`)
}

void main().catch((error) => {
  console.error('LinuxDo lite CLI failed', error)
  process.exit(1)
})
