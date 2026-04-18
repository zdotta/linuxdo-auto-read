import path from 'node:path'
import { pathToFileURL } from 'node:url'

import type { LiteConfig } from '../config/env'

export type SessionValidationResult =
  | { status: 'missing' }
  | { status: 'expired'; reason?: string }
  | { status: 'invalid'; reason: string }
  | { status: 'valid'; username: string | null }

export type HttpLoginResult =
  | { status: 'success'; username: string | null }
  | { status: 'failure'; reason: string }

export type PlaywrightLoginResult =
  | { status: 'success'; username: string | null }
  | { status: 'failure'; reason: string }

export type AuthSummary = {
  method: 'session' | 'http' | 'playwright'
  username: string | null
}

function buildModuleUrl(...segments: string[]): string {
  return pathToFileURL(path.resolve(process.cwd(), ...segments)).href
}

export async function ensureAuthenticated(
  config: LiteConfig,
  deps: {
    validateSession?: () => Promise<SessionValidationResult>
    httpLogin?: () => Promise<HttpLoginResult>
    playwrightLogin?: () => Promise<PlaywrightLoginResult>
  } = {}
): Promise<AuthSummary> {
  const validateSession =
    deps.validateSession ??
    (async () => {
      const sessionValidatorModule = (await import(
        buildModuleUrl('src', 'auth', 'session-validator.ts')
      )) as {
        validateSession: (input: {
          baseUrl: string
          sessionFile: string
        }) => Promise<SessionValidationResult>
      }

      return sessionValidatorModule.validateSession({
        baseUrl: config.baseUrl,
        sessionFile: config.sessionFile,
      })
    })

  const httpLogin =
    deps.httpLogin ??
    (async () => {
      const httpLoginModule = (await import(buildModuleUrl('src', 'auth', 'http-login.ts'))) as {
        loginWithHttp: (config: LiteConfig) => Promise<HttpLoginResult>
      }
      return httpLoginModule.loginWithHttp(config)
    })

  const playwrightLogin =
    deps.playwrightLogin ??
    (async () => {
      const playwrightLoginModule = (await import(
        buildModuleUrl('src', 'auth', 'playwright-login.ts')
      )) as {
        loginWithPlaywright: (config: LiteConfig) => Promise<PlaywrightLoginResult>
      }
      return playwrightLoginModule.loginWithPlaywright(config)
    })

  const currentSession = await validateSession()
  if (currentSession.status === 'valid') {
    return {
      method: 'session',
      username: currentSession.username,
    }
  }

  let httpResult: HttpLoginResult
  try {
    httpResult = await httpLogin()
  } catch (error) {
    httpResult = {
      status: 'failure',
      reason: error instanceof Error ? error.message : String(error),
    }
  }
  if (httpResult.status === 'success') {
    return {
      method: 'http',
      username: httpResult.username,
    }
  }

  const playwrightResult = await playwrightLogin()
  if (playwrightResult.status === 'success') {
    return {
      method: 'playwright',
      username: playwrightResult.username,
    }
  }

  throw new Error(
    `Authentication failed. HTTP: ${httpResult.reason}; Playwright: ${playwrightResult.reason}`
  )
}
