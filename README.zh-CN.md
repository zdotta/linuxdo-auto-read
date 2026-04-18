# linuxdo-auto-read-lite

`linuxdo-auto-read-lite` 是一个面向 Docker 部署的 LinuxDo 自动阅读项目。  
运行时会优先复用已有 session，失败后尝试 HTTP 登录，最后回退到 Playwright 登录。

[English README](README.md) | [部署文档（中文）](docs/DEPLOYMENT.zh-CN.md) | [Deployment Guide (EN)](docs/DEPLOYMENT.md)

## 核心特性

- Docker 优先，默认可直接 `docker compose` 部署。
- 三段式鉴权链路：`session 复用 -> HTTP 登录 -> Playwright 回退`。
- 支持 2FA（TOTP），可通过环境变量或密钥文件提供。
- 支持定时模式（`schedule`）和单次运行模式（`run-once`）。
- 内置 Python 探针脚本，便于登录与 session 导出诊断。

## 项目结构

```text
.
├── data/                  # 运行时状态/日志（仅保留 .gitkeep）
├── docs/                  # 文档
├── secrets/               # 密钥目录（仅保留 .gitkeep）
├── src/                   # TypeScript 运行逻辑
├── tools/                 # 辅助脚本/探针
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── package.json
```

## 快速开始

1. 复制环境变量模板：
```bash
cp .env.example .env
```
2. 编辑 `.env`，至少填写：
- `LINUXDO_USERNAME`
- `LINUXDO_PASSWORD`
- `LINUXDO_TOTP_SECRET_FILE`（推荐）或 `LINUXDO_TOTP_SECRET`
3. 如果使用文件形式的 2FA 密钥，将文件放到 `./secrets/linuxdo_totp`。
4. 启动服务：
```bash
docker compose up -d --build
```
5. 查看日志：
```bash
docker compose logs -f
```

## Docker 运行流程

- 镜像默认启动命令是 `npm run schedule`。
- 每次运行会按以下顺序鉴权：
1. 校验 `SESSION_FILE` 中的现有会话
2. 尝试 HTTP 登录
3. 失败后回退 Playwright 登录
- 运行数据会落盘到 `./data`。

## 环境变量概览

必填：
- `LINUXDO_USERNAME`
- `LINUXDO_PASSWORD`
- `LINUXDO_TOTP_SECRET_FILE` 或 `LINUXDO_TOTP_SECRET`

常用可选：
- `LINUXDO_BASE_URL`（默认 `https://linux.do`）
- `SESSION_FILE`（默认 `/app/data/linuxdo-storage-state.json`）
- `DATA_DIR`（默认 `/app/data`）
- `READ_COUNT`（默认 `20`）
- `RUN_AT`（默认 `03:30`，格式 `HH:mm`）
- `TZ`（默认 `Asia/Shanghai`）
- `PLAYWRIGHT_HEADLESS`（默认 `true`）
- `SCHEDULE_ENABLED`（默认 `true`）
- `EMPTY_QUEUE_RETRY_LIMIT`（默认 `3`）
- `EMPTY_QUEUE_RETRY_DELAY_MS`（默认 `60000`）

完整说明见 `.env.example`。

## 常用命令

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
