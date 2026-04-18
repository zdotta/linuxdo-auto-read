# 部署文档

本文档用于指导 `linuxdo-auto-read-lite` 的 Docker 部署。

## 前置条件

- 已安装 Docker Engine 与 Docker Compose 插件。
- 主机/容器可以访问 `https://linux.do`。
- 可用的 LinuxDo 账号（用户名与密码）。
- 2FA 的 TOTP 密钥（推荐使用 `./secrets` 中的文件方式）。

## 1. 准备环境变量

从模板生成 `.env`：

```bash
cp .env.example .env
```

至少填写以下变量：

- `LINUXDO_USERNAME`
- `LINUXDO_PASSWORD`
- `LINUXDO_TOTP_SECRET_FILE`（推荐）或 `LINUXDO_TOTP_SECRET`

Docker 场景建议保留默认：

- `DATA_DIR=/app/data`
- `SESSION_FILE=/app/data/linuxdo-storage-state.json`
- `TZ=Asia/Shanghai`（或你的本地时区）

## 2. 准备 TOTP 密钥文件

如果使用文件方式（推荐）：

1. 新建 `secrets/linuxdo_totp`
2. 将 Base32 格式的 TOTP 密钥写入该文件（纯文本）
3. `.env` 中保持一致：
   - `LINUXDO_TOTP_SECRET_FILE=/run/secrets/linuxdo_totp`

`docker-compose.yml` 已经包含挂载：

- `./secrets` -> `/run/secrets`（只读）

## 3. 构建并启动

```bash
docker compose up -d --build
```

容器默认执行 `npm run schedule`。

## 4. 日志与常用运维命令

实时日志：

```bash
docker compose logs -f
```

重启服务：

```bash
docker compose restart
```

停止服务：

```bash
docker compose down
```

更新后重建：

```bash
docker compose up -d --build
```

## 5. 数据持久化

以下目录在宿主机持久化：

- `./data`：会话状态、历史记录等运行数据
- `./secrets`：密钥文件

按需对这两个目录做备份。

## 6. 常见问题排查

容器启动失败：

- 检查 `.env` 必填项是否缺失。
- 用 `docker compose logs -f` 查看具体报错。

2FA 持续失败：

- 检查 `secrets/linuxdo_totp` 内容是否为正确 Base32 密钥。
- 校准主机时间，避免时间漂移导致验证码失效。
- 用 `python tools/python_totp.py` 检查实时验证码生成逻辑。

session 无法复用：

- 确认 `SESSION_FILE` 指向 `/app/data/linuxdo-storage-state.json`（或你配置的路径）。
- 确认 `./data` 挂载可写。

阅读数始终为 0：

- 调整 `READ_COUNT`、`EMPTY_QUEUE_RETRY_LIMIT`、`EMPTY_QUEUE_RETRY_DELAY_MS`。
- 结合日志判断是否命中空队列重试上限。
