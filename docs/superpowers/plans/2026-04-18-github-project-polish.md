# GitHub Project Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restructure the extracted release into a clean GitHub-ready project root and add the requested bilingual basic documentation.

**Architecture:** Promote the inner project directory to the repository root, delete the zip artifact, preserve the existing runtime files, and rewrite the project-facing docs around the new root layout. Keep the runtime code unchanged except for path/name references in docs and metadata.

**Tech Stack:** PowerShell file operations, Markdown documentation, existing Node/TypeScript + Docker project files

---

### Task 1: Flatten the project root

**Files:**
- Move: `F:\workspace_gsd_sp\linuxdo-auto-read-lite-v0.1.0\linuxdo-auto-read-lite-v0.1.0\*`
- Delete: `F:\workspace_gsd_sp\linuxdo-auto-read-lite-v0.1.0\linuxdo-auto-read-lite-v0.1.0.zip`
- Delete: `F:\workspace_gsd_sp\linuxdo-auto-read-lite-v0.1.0\linuxdo-auto-read-lite-v0.1.0\` (after contents are moved)

- [ ] **Step 1: Inspect the current root and inner directory contents**
- [ ] **Step 2: Move the inner project files and folders to the outer root**
- [ ] **Step 3: Delete the zip artifact**
- [ ] **Step 4: Delete the now-empty inner wrapper directory**
- [ ] **Step 5: Verify the new root layout**

### Task 2: Add GitHub basic project files

**Files:**
- Create: `F:\workspace_gsd_sp\linuxdo-auto-read-lite-v0.1.0\.gitignore`
- Create: `F:\workspace_gsd_sp\linuxdo-auto-read-lite-v0.1.0\LICENSE`
- Create: `F:\workspace_gsd_sp\linuxdo-auto-read-lite-v0.1.0\README.zh-CN.md`
- Create: `F:\workspace_gsd_sp\linuxdo-auto-read-lite-v0.1.0\docs\DEPLOYMENT.md`
- Create: `F:\workspace_gsd_sp\linuxdo-auto-read-lite-v0.1.0\docs\DEPLOYMENT.zh-CN.md`
- Modify: `F:\workspace_gsd_sp\linuxdo-auto-read-lite-v0.1.0\README.md`
- Modify: `F:\workspace_gsd_sp\linuxdo-auto-read-lite-v0.1.0\.env.example`

- [ ] **Step 1: Write `.gitignore` with runtime/dependency/cache ignores**
- [ ] **Step 2: Add MIT `LICENSE`**
- [ ] **Step 3: Rewrite `README.md` as the English GitHub landing page**
- [ ] **Step 4: Write `README.zh-CN.md` as the Chinese landing page**
- [ ] **Step 5: Add English and Chinese deployment docs under `docs/`**
- [ ] **Step 6: Review and tighten `.env.example` comments for GitHub readers**

### Task 3: Final consistency pass

**Files:**
- Verify: `F:\workspace_gsd_sp\linuxdo-auto-read-lite-v0.1.0\package.json`
- Verify: `F:\workspace_gsd_sp\linuxdo-auto-read-lite-v0.1.0\docker-compose.yml`
- Verify: `F:\workspace_gsd_sp\linuxdo-auto-read-lite-v0.1.0\README.md`
- Verify: `F:\workspace_gsd_sp\linuxdo-auto-read-lite-v0.1.0\README.zh-CN.md`

- [ ] **Step 1: Confirm the project name is consistently written as `linuxdo-auto-read-lite`**
- [ ] **Step 2: Verify the root contains the expected GitHub-ready structure**
- [ ] **Step 3: Run `npm run verify` if dependencies are present; otherwise report that dependency installation is required**
- [ ] **Step 4: Summarize the final upload-ready repository layout**
