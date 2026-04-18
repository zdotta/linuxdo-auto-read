import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { request } from 'playwright'

import type { StorageState } from './session-store'

type ResponseLike = {
  status: () => number
  json: () => Promise<unknown>
}

type RequestContextLike = {
  get: (url: string, options?: Record<string, unknown>) => Promise<ResponseLike>
  dispose: () => Promise<void>
}

type RequestFactory = (input: { baseURL: string; storageState: StorageState }) => Promise<RequestContextLike>

export type SessionValidationResult =
  | { status: 'missing' }
  | { status: 'expired'; reason?: string }
  | { status: 'invalid'; reason: string }
  | { status: 'valid'; username: string | null }

export async function validateSession(
  input: { baseUrl: string; sessionFile: string },
  deps: {
    loadStorageState?: (filePath: string) => StorageState | null | Promise<StorageState | null>
    requestFactory?: RequestFactory
  } = {}
): Promise<SessionValidationResult> {
  const requestFactory =
    deps.requestFactory ??
    (async ({ baseURL, storageState }) =>
      request.newContext({
        baseURL,
        storageState: storageState as never,
      }))

  const loadStorageState =
    deps.loadStorageState ??
    (async (filePath: string) => {
      const sessionStoreModuleUrl = pathToFileURL(
        path.resolve(process.cwd(), 'src', 'auth', 'session-store.ts')
      ).href
      const sessionStoreModule = (await import(sessionStoreModuleUrl)) as {
        loadStorageState: (targetFilePath: string) => StorageState | null
      }
      return sessionStoreModule.loadStorageState(filePath)
    })

  const storageState = await loadStorageState(input.sessionFile)
  if (!storageState) return { status: 'missing' }
  if ((storageState.cookies || []).length === 0) {
    return { status: 'expired', reason: 'storageState contains no linux.do cookies' }
  }

  const client = await requestFactory({
    baseURL: input.baseUrl,
    storageState,
  })

  try {
    const response = await client.get('/session/current.json', {
      failOnStatusCode: false,
    })

    if (response.status() === 200) {
      const body = (await response.json()) as { current_user?: { username?: string } }
      return {
        status: 'valid',
        username: body.current_user?.username ?? null,
      }
    }

    if (response.status() === 404) {
      return {
        status: 'expired',
        reason: '/session/current.json returned 404',
      }
    }

    return {
      status: 'invalid',
      reason: `/session/current.json returned ${response.status()}`,
    }
  } finally {
    await client.dispose()
  }
}
