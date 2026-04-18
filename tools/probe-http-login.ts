import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { request } from 'playwright'

async function main() {
  const { loadConfig } = (await import(
    pathToFileURL(path.join(process.cwd(), 'src', 'config', 'env.ts')).href
  )) as {
    loadConfig: (env?: Record<string, string | undefined>) => {
      baseUrl: string
    }
  }
  const config = loadConfig(process.env)
  const parserModule = (await import(
    pathToFileURL(path.join(process.cwd(), 'src', 'auth', 'http-form-parser.ts')).href
  )) as {
    extractLoginSnapshot: (html: string, baseUrl: string) => unknown
  }

  const client = await request.newContext({
    baseURL: config.baseUrl,
  })

  try {
    const loginPage = await client.get('/login', { failOnStatusCode: false })
    const loginHtml = await loginPage.text()
    const payload = {
      checkedAt: new Date().toISOString(),
      loginPageStatus: loginPage.status(),
      loginSnapshot: parserModule.extractLoginSnapshot(loginHtml, config.baseUrl),
    }

    const outFile = path.resolve(process.cwd(), 'output', 'http-login-probe.json')
    fs.mkdirSync(path.dirname(outFile), { recursive: true })
    fs.writeFileSync(outFile, JSON.stringify(payload, null, 2), 'utf8')
    console.log(`HTTP login probe written to ${outFile}`)
  } finally {
    await client.dispose()
  }
}

void main()
