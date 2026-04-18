# linuxdo-auto-read-lite GitHub 项目整理设计

## 背景

当前目录 `F:\workspace_gsd_sp\linuxdo-auto-read-lite-v0.1.0` 不是一个适合直接上传到 GitHub 的项目根目录。主要问题有：

1. 仓库根目录外层只包含一个同名内层目录和一个 zip 文件；
2. 真正的源码、Docker 配置、README 都在内层目录；
3. 现有 README 偏向“发行包说明”，不符合 GitHub 项目首页的表达方式；
4. 缺少基础的 GitHub 项目级文档，如中英双语 README、部署文档、LICENSE、`.gitignore`。

用户希望把它整理成一个更完整的 GitHub 项目，并明确要求：

1. 根目录不带版本号语义；
2. 项目统一命名为 `linuxdo-auto-read-lite`；
3. 文档采用分离文件：`README.md`（英文）+ `README.zh-CN.md`（中文）；
4. 当前范围只做“基础版”项目整理；
5. 外层 zip 文件直接删除。

## 目标

1. 将内层项目目录提升为仓库根项目结构。
2. 删除根目录下的 zip 文件。
3. 统一项目名为 `linuxdo-auto-read-lite`。
4. 补齐基础版 GitHub 项目文件：
   - `README.md`
   - `README.zh-CN.md`
   - `docs/DEPLOYMENT.md`
   - `docs/DEPLOYMENT.zh-CN.md`
   - `LICENSE`
   - `.gitignore`
   - `.env.example`（保留并优化）
5. 保持当前 Docker 部署入口仍可用。

## 非目标

1. 不做完整开源社区治理材料（如 `CONTRIBUTING.md`、issue templates、PR templates）。
2. 不调整当前运行逻辑的业务行为。
3. 不引入版本发布或 GitHub Actions 工作流。

## 方案

### 1. 目录结构重整

将以下路径：

- `F:\workspace_gsd_sp\linuxdo-auto-read-lite-v0.1.0\linuxdo-auto-read-lite-v0.1.0\`

中的项目内容整体提升到：

- `F:\workspace_gsd_sp\linuxdo-auto-read-lite-v0.1.0\`

提升后根目录应直接包含：

- `.dockerignore`
- `.env.example`
- `.gitignore`
- `LICENSE`
- `Dockerfile`
- `docker-compose.yml`
- `package.json`
- `package-lock.json`
- `tsconfig.json`
- `README.md`
- `README.zh-CN.md`
- `docs/`
- `src/`
- `tools/`
- `data/`
- `secrets/`

### 2. 文档组织

#### `README.md`

英文首页文档，解决：

1. 项目是什么；
2. 它能做什么；
3. 如何快速启动；
4. Docker 如何部署；
5. 去哪里看更详细的部署文档。

#### `README.zh-CN.md`

中文首页文档，与英文 README 保持结构对齐，但用更自然的中文表达。

#### `docs/DEPLOYMENT.md`

英文部署文档，写 Docker 部署、`.env` 配置、`secrets` 放置、日志与排障。

#### `docs/DEPLOYMENT.zh-CN.md`

中文部署文档，与英文版本对齐。

### 3. 项目命名统一

文档标题、简介、说明文字统一使用：

- `linuxdo-auto-read-lite`

不把版本号放进项目标题。

### 4. 基础项目文件

#### `.gitignore`

至少忽略：

- `node_modules/`
- `__pycache__/`
- `*.pyc`
- `.env`
- `data/` 中的运行产物（保留 `.gitkeep`）
- `output/`

#### `LICENSE`

采用 MIT License。

### 5. 保持部署材料可用

现有以下文件保留为项目正式入口：

- `Dockerfile`
- `docker-compose.yml`
- `.env.example`

它们会在整理后继续位于仓库根目录，确保项目 clone 后即可按文档部署。

## 验证

完成整理后应满足：

1. 仓库根目录直接可见源码与部署材料；
2. GitHub 首页可由 README 正常呈现；
3. 中英双语 README 与部署文档齐全；
4. zip 文件已删除；
5. `npm run verify` 仍然可运行（若依赖已安装）。

## 结论

本次整理以“把当前发行包整理成像样的 GitHub 仓库”为目标，不改动核心运行逻辑，重点完成结构扁平化、双语文档与基础仓库元信息补齐。
