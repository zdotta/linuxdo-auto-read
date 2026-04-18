import path from 'node:path';

export type LiteConfig = {
  baseUrl: string;
  username?: string;
  password?: string;
  totpSecret?: string;
  totpSecretFile: string;
  dataDir: string;
  sessionFile: string;
  readCount: number;
  runAt: string;
  tz: string;
  authMode: 'auto';
  playwrightHeadless: boolean;
  scheduleEnabled: boolean;
  emptyQueueRetryLimit: number;
  emptyQueueRetryDelayMs: number;
};

type EnvLike = Record<string, string | undefined>;

export function readString(value: string | undefined): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function readPositiveInt(value: string | undefined, fallback: number, key: string): number {
  const raw = readString(value);
  if (!raw) {
    return fallback;
  }

  if (!/^\d+$/.test(raw)) {
    throw new Error(`${key} must be a positive integer`);
  }

  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new Error(`${key} must be a positive integer`);
  }

  return parsed;
}

export function readBoolean(value: string | undefined, fallback: boolean): boolean {
  const raw = readString(value);
  if (!raw) {
    return fallback;
  }

  const normalized = raw.toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) {
    return true;
  }
  if (['0', 'false', 'no', 'off'].includes(normalized)) {
    return false;
  }

  throw new Error(`Invalid boolean value: ${value}`);
}

export function normalizeRunAt(value: string | undefined, fallback = '03:30'): string {
  const raw = readString(value) ?? fallback;
  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(raw)) {
    throw new Error('RUN_AT must be in HH:mm format');
  }

  return raw;
}

export function loadConfig(env: EnvLike = process.env as EnvLike): LiteConfig {
  const dataDir = readString(env.DATA_DIR) ?? '/app/data';
  const baseUrl = (readString(env.LINUXDO_BASE_URL) ?? 'https://linux.do').replace(/\/+$/, '');

  const totpSecretFileValue = readString(env.LINUXDO_TOTP_SECRET_FILE) ?? '2fa.txt';
  const totpSecretFile = path.isAbsolute(totpSecretFileValue)
    ? totpSecretFileValue
    : path.resolve(process.cwd(), totpSecretFileValue);

  const sessionFileValue = readString(env.SESSION_FILE);
  const sessionFile = sessionFileValue
    ? path.isAbsolute(sessionFileValue)
      ? sessionFileValue
      : path.resolve(dataDir, sessionFileValue)
    : path.resolve(dataDir, 'linuxdo-storage-state.json');

  return {
    baseUrl,
    username: readString(env.LINUXDO_USERNAME),
    password: readString(env.LINUXDO_PASSWORD),
    totpSecret: readString(env.LINUXDO_TOTP_SECRET),
    totpSecretFile,
    dataDir,
    sessionFile,
    readCount: readPositiveInt(env.READ_COUNT, 20, 'READ_COUNT'),
    runAt: normalizeRunAt(env.RUN_AT),
    tz: readString(env.TZ) ?? 'Asia/Shanghai',
    authMode: 'auto',
    playwrightHeadless: readBoolean(env.PLAYWRIGHT_HEADLESS, true),
    scheduleEnabled: readBoolean(env.SCHEDULE_ENABLED, true),
    emptyQueueRetryLimit: readPositiveInt(env.EMPTY_QUEUE_RETRY_LIMIT, 3, 'EMPTY_QUEUE_RETRY_LIMIT'),
    emptyQueueRetryDelayMs: readPositiveInt(
      env.EMPTY_QUEUE_RETRY_DELAY_MS,
      60000,
      'EMPTY_QUEUE_RETRY_DELAY_MS',
    ),
  };
}
