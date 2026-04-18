# linuxdo-auto-read-lite

`linuxdo-auto-read-lite` is a Docker-first automation project for daily reading tasks on LinuxDo. It reuses existing session state first, then falls back to HTTP login, and finally Playwright login when needed.

[Chinese README](README.zh-CN.md) | [Deployment Guide](docs/DEPLOYMENT.md) | [Chinese Deployment Guide](docs/DEPLOYMENT.zh-CN.md)

## Features

- Docker-ready runtime with persistent data and secrets mounts.
- Multi-step authentication strategy: session reuse -> HTTP login -> Playwright fallback.
- Built-in TOTP support from environment variable or secret file.
- Scheduled mode (`npm run schedule`) and one-shot mode (`npm run run-once`).
- Python probes for TOTP checks and login/session export diagnostics.

## Repository Structure

```text
.
|-- data/                  # Runtime state and logs (except .gitkeep ignored by git)
|-- docs/                  # Project and deployment docs
|-- secrets/               # Secret files (except .gitkeep ignored by git)
|-- src/                   # TypeScript runtime logic
|-- tools/                 # Helper and probe scripts
|-- Dockerfile
|-- docker-compose.yml
|-- .env.example
`-- package.json
```

## Quick Start

1. Copy environment template:
```bash
cp .env.example .env
```
2. Edit `.env` and set required fields:
- `LINUXDO_USERNAME`
- `LINUXDO_PASSWORD`
- `LINUXDO_TOTP_SECRET_FILE` (recommended) or `LINUXDO_TOTP_SECRET`
3. Place TOTP secret file at `./secrets/linuxdo_totp` if you use file-based secret.
4. Start with Docker Compose:
```bash
docker compose up -d --build
```
5. Follow logs:
```bash
docker compose logs -f
```

## Docker Runtime Flow

- Container default command is `npm run schedule`.
- Authentication attempts per run:
1. Existing session validation (`SESSION_FILE`)
2. HTTP login
3. Playwright login fallback
- Runtime state is persisted under `./data`.

## Environment Variables Overview

Required:
- `LINUXDO_USERNAME`
- `LINUXDO_PASSWORD`
- `LINUXDO_TOTP_SECRET_FILE` or `LINUXDO_TOTP_SECRET`

Common optional:
- `LINUXDO_BASE_URL` (default: `https://linux.do`)
- `SESSION_FILE` (default: `/app/data/linuxdo-storage-state.json`)
- `DATA_DIR` (default: `/app/data`)
- `READ_COUNT` (default: `20`)
- `RUN_AT` (default: `03:30`, `HH:mm`)
- `TZ` (default: `Asia/Shanghai`)
- `PLAYWRIGHT_HEADLESS` (default: `true`)
- `SCHEDULE_ENABLED` (default: `true`)
- `EMPTY_QUEUE_RETRY_LIMIT` (default: `3`)
- `EMPTY_QUEUE_RETRY_DELAY_MS` (default: `60000`)

See `.env.example` for the full reference.

## Useful Commands

```bash
npm run verify
npm run run-once
npm run schedule
npm run auth:http
npm run auth:playwright
npm run probe:http-login
python tools/python_totp.py
python tools/python_login_probe.py
```
