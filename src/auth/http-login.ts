import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { request } from 'playwright'

import type { LiteConfig } from '../config/env'
import type { StorageState } from './session-store'

type ResponseLike = {
  status: () => number
  headers: () => Record<string, string>
  text: () => Promise<string>
  json: () => Promise<unknown>
}

type RequestContextLike = {
  get: (url: string, options?: Record<string, unknown>) => Promise<ResponseLike>
  post: (url: string, options?: Record<string, unknown>) => Promise<ResponseLike>
  storageState: () => Promise<StorageState>
  dispose: () => Promise<void>
}

type RequestFactory = () => Promise<RequestContextLike>

export type HttpLoginResult =
  | { status: 'success'; username: string | null }
  | { status: 'failure'; reason: string }

function buildModuleUrl(...segments: string[]): string {
  return pathToFileURL(path.resolve(process.cwd(), ...segments)).href
}

async function currentUser(client: RequestContextLike): Promise<string | null> {
  const response = await client.get('/session/current.json', {
    failOnStatusCode: false,
  })

  if (response.status() !== 200) return null
  const body = (await response.json()) as { current_user?: { username?: string } }
  return body.current_user?.username ?? null
}

function buildHeaders(baseUrl: string, csrfToken: string): Record<string, string> {
  return {
    referer: `${baseUrl}/login`,
    ...(csrfToken ? { 'x-csrf-token': csrfToken } : {}),
  }
}

export async function loginWithHttp(
  config: LiteConfig,
  deps: {
    requestFactory?: RequestFactory
    getCurrentTotpToken?: (config: LiteConfig) => string
  } = {}
): Promise<HttpLoginResult> {
  if (!config.username || !config.password) {
    return { status: 'failure', reason: 'Missing LINUXDO_USERNAME or LINUXDO_PASSWORD' }
  }

  const requestFactory =
    deps.requestFactory ??
    (async () => request.newContext({ baseURL: config.baseUrl }))
  const client = await requestFactory()

  try {
    const parserModule = (await import(buildModuleUrl('src', 'auth', 'http-form-parser.ts'))) as {
      extractLoginSnapshot: (html: string, baseUrl: string) => {
        action: string
        csrfToken: string
        hiddenFields: Record<string, string>
      }
      extractSecondFactorForm: (
        html: string,
        baseUrl: string
      ) => { action: string; tokenFieldName: string; hiddenFields: Record<string, string> } | null
    }
    const sessionStoreModule = (await import(buildModuleUrl('src', 'auth', 'session-store.ts'))) as {
      saveStorageState: (filePath: string, state: StorageState, baseUrl: string) => StorageState
    }
    const totpModule = (await import(buildModuleUrl('src', 'shared', 'totp.ts'))) as {
      getCurrentTotpToken: (config: LiteConfig) => string
    }

    const getCurrentTotpToken = deps.getCurrentTotpToken ?? totpModule.getCurrentTotpToken

    const loginPage = await client.get('/login', { failOnStatusCode: false })
    const loginHtml = await loginPage.text()
    const loginSnapshot = parserModule.extractLoginSnapshot(loginHtml, config.baseUrl)

    const primaryResponse = await client.post(loginSnapshot.action, {
      failOnStatusCode: false,
      headers: buildHeaders(config.baseUrl, loginSnapshot.csrfToken),
      form: {
        ...loginSnapshot.hiddenFields,
        login: config.username,
        password: config.password,
      },
    })

    const primaryUser = await currentUser(client)
    if (primaryUser) {
      sessionStoreModule.saveStorageState(config.sessionFile, await client.storageState(), config.baseUrl)
      return { status: 'success', username: primaryUser }
    }

    const primaryBody = await primaryResponse.text()
    const secondFactorForm =
      parserModule.extractSecondFactorForm(primaryBody, config.baseUrl) ??
      parserModule.extractSecondFactorForm(
        await (await client.get('/login', { failOnStatusCode: false })).text(),
        config.baseUrl
      )

    if (!secondFactorForm) {
      return {
        status: 'failure',
        reason: primaryBody.slice(0, 300) || 'Primary login did not create a session',
      }
    }

    await client.post(secondFactorForm.action, {
      failOnStatusCode: false,
      headers: buildHeaders(config.baseUrl, loginSnapshot.csrfToken),
      form: {
        ...secondFactorForm.hiddenFields,
        [secondFactorForm.tokenFieldName]: getCurrentTotpToken(config),
        password: secondFactorForm.hiddenFields.password || config.password,
      },
    })

    const secondFactorUser = await currentUser(client)
    if (!secondFactorUser) {
      return { status: 'failure', reason: 'Second-factor submission did not create a valid session' }
    }

    sessionStoreModule.saveStorageState(config.sessionFile, await client.storageState(), config.baseUrl)
    return { status: 'success', username: secondFactorUser }
  } finally {
    await client.dispose()
  }
}
