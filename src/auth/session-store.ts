import fs from 'node:fs'
import path from 'node:path'

export type StorageStateCookie = {
  name: string
  value: string
  domain: string
  path: string
  expires: number
  httpOnly: boolean
  secure: boolean
  sameSite: 'Strict' | 'Lax' | 'None'
}

export type StorageStateOrigin = {
  origin: string
  localStorage: Array<{
    name: string
    value: string
  }>
}

export type StorageState = {
  cookies: StorageStateCookie[]
  origins: StorageStateOrigin[]
}

function matchesHost(domain: string, hostname: string): boolean {
  const normalized = domain.replace(/^\./, '')
  return normalized === hostname || hostname.endsWith(`.${normalized}`)
}

export function filterStorageStateForBaseUrl(state: StorageState, baseUrl: string): StorageState {
  const hostname = new URL(baseUrl).hostname

  return {
    cookies: (state.cookies || []).filter((cookie: StorageStateCookie) =>
      matchesHost(cookie.domain, hostname)
    ),
    origins: (state.origins || []).filter((origin: StorageStateOrigin) => {
      try {
        return new URL(origin.origin).hostname === hostname
      } catch {
        return false
      }
    }),
  }
}

export function loadStorageState(filePath: string): StorageState | null {
  if (!fs.existsSync(filePath)) return null

  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as StorageState
  return {
    cookies: parsed.cookies || [],
    origins: parsed.origins || [],
  }
}

export function saveStorageState(filePath: string, state: StorageState, baseUrl: string): StorageState {
  const filtered = filterStorageStateForBaseUrl(state, baseUrl)
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, JSON.stringify(filtered, null, 2), 'utf8')
  return filtered
}
