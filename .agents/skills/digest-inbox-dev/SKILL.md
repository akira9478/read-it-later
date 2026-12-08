---
name: digest-inbox-dev
description: >-
  Use this skill when developing, modifying, debugging, verifying, or deploying
  the Digest Inbox (read-it-later) web application. Covers project invariants
  (12-column IndexedDB & Google Sheets schema, expiry rules, zero-backend
  constraints), local verification, and GitHub Pages release readiness checks.
---

# Read-it-later 專案開發與發佈規範

本 Skill 定義 **Read-it-later**（Omnivore 風格 Admin Page）的架構不變量、修改流程與 GitHub Pages 上線前驗證步驟。

## 1. 專案關鍵檔案索引

- **資料型別與本機儲存**：`src/types.ts`、`src/db/database.ts`（Dexie.js / IndexedDB）
- **雲端同步層**：`src/services/googleSync.ts`（GIS OAuth `drive.file` + Sheets API v4）
- **入庫解析與清洗**：`src/utils/urlParser.ts`（網址提取、追蹤參數清洗、YouTube oEmbed、純筆記降級）
- **提醒期限樣式與排序**：`src/utils/expiry.ts`（純樣式標示、逾期計算與排序）
- **Markdown 與 AI 快捷鍵**：`src/utils/markdown.ts`、`src/utils/aiShortcuts.ts`
- **Admin Page 介面元件**：`src/App.tsx`、`src/components/Sidebar.tsx`、`src/components/ItemRow.tsx`、`src/components/ItemDetailPane.tsx`、`src/components/MediaPreview.tsx`、`src/components/MarkdownEditor.tsx`、`src/components/QuickAddModal.tsx`、`src/components/SettingsModal.tsx`
- **GitHub Pages 與 PWA**：`vite.config.ts`、`public/manifest.webmanifest`、`public/sw.js`、`public/.nojekyll`、`.github/workflows/deploy.yml`

## 2. 不可破壞的核心不變量

修改程式碼前，先確認以下規格（完整欄位與同步細則請見 [schema-and-sync.md](./references/schema-and-sync.md)）：

1. **產品命名與介面慣例**：專案名稱為 **Read-it-later**；無「收件匣」概念；列表為單純列表（`全部列表` / `已完成`），不建立「保鮮期內／已逾期」獨立分類頁籤，期限僅透過列樣式（紅線、紅字、微降透明度）呈現。
2. **12 欄 A–L 試算表契約**：Google Sheet 欄位順序必須固定為 `id, type, title, url, domain, content_md, tags, status, due_at, created_at, updated_at, deleted`。`sync_state` 僅存於本機 IndexedDB，絕不可上傳至試算表。
3. **軟刪除與 LWW 同步**：刪除一律標記 `deleted: true` 並更新 `updated_at`；同步時不得物理刪列，需以 `id` 進行 `updated_at` Last-Write-Wins 全表合併後單次覆寫。
4. **逾期絕不自動刪除**：超過 `due_at`（且 `due_at !== 0`）僅以紅色提醒樣式與降淡顯示，絕不自動刪除。
5. **零後端 / 零 API Key 原則**：
   - 僅使用最小權限 Scope `https://www.googleapis.com/auth/drive.file`。
   - YouTube 嵌入固定使用 `https://www.youtube-nocookie.com/embed/{VIDEO_ID}` 與免金鑰 `oembed`。
   - AI 整理（ChatGPT / Gemini / NotebookLM）僅透過外連網址與剪貼簿完成，不得要求使用者填寫 LLM API Key。
6. **GitHub Pages 子路徑相容**：
   - `vite.config.ts` 必須維持 `base: './'`。
   - `index.html`、`manifest.webmanifest`、`sw.js` 內所有靜態資源路徑必須為相對路徑（`./...`），避免在 `https://<user>.github.io/<repo>/` 404。
   - `public/.nojekyll` 必須保留，確保建置後進到 `dist/.nojekyll`。

## 3. 修改與發佈驗證流程

每次完成功能修改、重構或準備推上 `main` 部署 GitHub Pages 前，請依序執行：

1. 若有調整資料結構、保鮮期規則或同步欄位，先查閱並同步更新 [schema-and-sync.md](./references/schema-and-sync.md)。
2. 執行自動化驗證腳本 [verify.mjs](./scripts/verify.mjs)：
   ```bash
   node .agents/skills/digest-inbox-dev/scripts/verify.mjs
   ```
   該腳本會自動檢查：
   - TypeScript 型別檢查與 Vite 正式建置（`npm run build`）
   - `dist/` 必備 GitHub Pages 與 PWA 產物（`.nojekyll`、`manifest.webmanifest`、`sw.js`、`icon.svg`）
   - `dist/index.html` 無絕對根路徑資源引用（確保子路徑部署不破圖）
   - 核心純函式斷言測試（網址提取與追蹤參數清洗、純筆記降級、保鮮期標籤、緊迫度/新鮮度排序）
3. 檢查 `git status`，確認未誤提交 `dist/`、`node_modules/` 或 `*.tsbuildinfo`。
4. 推送至 `main` 後，提醒使用者於 GitHub **Settings → Pages → Source** 確認為 **GitHub Actions**，並於 Actions 確認 `Deploy Digest Inbox to GitHub Pages` 綠燈通過。
