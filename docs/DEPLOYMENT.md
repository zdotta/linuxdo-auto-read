# Deployment Guide

This guide covers practical Docker deployment for `linuxdo-auto-read-lite`.

## Prerequisites

- Docker Engine and Docker Compose plugin available.
- Network access from the host/container to `https://linux.do`.
- A LinuxDo account with username/password.
- TOTP secret for 2FA (recommended as a file under `./secrets`).

## 1. Prepare Environment File

Create `.env` from the template:

```bash
cp .env.example .env
```

Set at least:

- `LINUXDO_USERNAME`
- `LINUXDO_PASSWORD`
- `LINUXDO_TOTP_SECRET_FILE` (recommended) or `LINUXDO_TOTP_SECRET`

Recommended Docker defaults:

- `DATA_DIR=/app/data`
- `SESSION_FILE=/app/data/linuxdo-storage-state.json`
- `TZ=Asia/Shanghai` (or your local timezone)

## 2. Prepare TOTP Secret File

If you use file-based TOTP (recommended):

1. Create `secrets/linuxdo_totp`
2. Put your Base32 TOTP secret in that file (plain text, no extra formatting)
3. Keep `.env` aligned:
   - `LINUXDO_TOTP_SECRET_FILE=/run/secrets/linuxdo_totp`

`docker-compose.yml` already mounts:

- `./secrets` -> `/run/secrets` (read-only)

## 3. Build and Start

```bash
docker compose up -d --build
```

The container runs `npm run schedule` by default.

## 4. Logs and Runtime Operations

Tail logs:

```bash
docker compose logs -f
```

Restart service:

```bash
docker compose restart
```

Stop service:

```bash
docker compose down
```

Rebuild after updates:

```bash
docker compose up -d --build
```

## 5. Data Persistence

Persistent host directories:

- `./data` stores session/state/history outputs
- `./secrets` stores secret files

Ensure these directories are backed up if needed.

## 6. Troubleshooting

Container fails at startup:

- Check `.env` for missing required values.
- Run `docker compose logs -f` to inspect auth or config errors.

2FA keeps failing:

- Verify the secret in `secrets/linuxdo_totp` is correct Base32 content.
- Confirm server time and host time are synchronized.
- Use `python tools/python_totp.py` to inspect generated code behavior.

Session not reused:

- Confirm `SESSION_FILE` points to `/app/data/linuxdo-storage-state.json` (or your intended path).
- Check `./data` mount is writable by Docker.

No topics read:

- Adjust `READ_COUNT`, `EMPTY_QUEUE_RETRY_LIMIT`, and `EMPTY_QUEUE_RETRY_DELAY_MS`.
- Review runtime logs to see queue and retry behavior.
