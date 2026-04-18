import fs from 'node:fs'
import * as OTPAuth from 'otpauth'

import type { LiteConfig } from '../config/env'

function readSecret(config: LiteConfig): string {
  if (config.totpSecret) {
    return config.totpSecret.replace(/\s+/g, '')
  }

  if (config.totpSecretFile && fs.existsSync(config.totpSecretFile)) {
    return fs.readFileSync(config.totpSecretFile, 'utf8').trim().replace(/\s+/g, '')
  }

  throw new Error('Missing TOTP secret. Set LINUXDO_TOTP_SECRET or LINUXDO_TOTP_SECRET_FILE.')
}

export function getCurrentTotpToken(config: LiteConfig): string {
  return new OTPAuth.TOTP({
    issuer: 'LinuxDo',
    label: config.username || 'linux.do',
    algorithm: 'SHA1',
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(readSecret(config)),
  }).generate()
}
