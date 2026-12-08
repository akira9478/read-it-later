# Digest Inbox · 資訊消化型簡表

專注於「消化囤積內容（Read-it-later / Watch-it-later）」的零後端純前端 Web 應用程式，原生支援 **GitHub Pages** 部署與 **PWA** 離線使用。

## 核心特色

- **極低摩擦快速入庫**：右上 / 右下 `[ + 貼上網址 ]`、桌機全域 `Ctrl/Cmd + V`、`/?add={encoded_url}`（iOS 捷徑 / 書籤小工具），自動清洗追蹤參數（`igsh`、`igshid`、`si`、`utm_*`、`fbclid` 等）並偵測重複網址。
- **資訊保鮮期機制（不刪除，僅調整顯示）**：預設 7 天保鮮期，支援 `📌 常駐`、`⏳ 剩 X 天`、`🔥 今天到期`、`⚠️ 逾期 X 天`（逾期整列降淡至 `0.65`），提供 `[+7d]`、`[∞]` 快捷調整與「緊迫度 / 新鮮度」排序切換。
- **簡表展開式消化體驗**：支援 YouTube `youtube-nocookie.com` 內嵌與 oEmbed 自動補抓片名、Instagram 貼文 / Reels 內嵌、內建 `marked` + `DOMPurify` Markdown 編輯器（編輯 / 預覽 / 並排，500ms 自動節流儲存）。
- **零 API Key AI 整理與 NotebookLM 快捷串接**：一鍵用 ChatGPT 整理、複製指令開 Gemini、複製網址開 NotebookLM（可於設定自訂專屬筆記本連結）。
- **Local-first + Google Sheets 雙向同步**：本機使用 IndexedDB（`Dexie.js`）秒開離線讀寫；可綁定使用者自己的 Google 帳號（最小權限 `drive.file`），自動建立 `Digest_Inbox_DB` 試算表並以 `updated_at` 進行 Last-Write-Wins 全表同步。

## GitHub Pages 部署方式

本專案已內建 `.github/workflows/deploy.yml`：

1. 將程式碼推送至 GitHub 的 `main` 分支。
2. 前往 GitHub Repository 的 **Settings → Pages**。
3. 在 **Build and deployment → Source** 選擇 **GitHub Actions**。
4. 等待 `Deploy Digest Inbox to GitHub Pages` workflow 執行完成，即可透過 `https://<你的帳號>.github.io/<repo名稱>/` 開啟服務。

## Google 試算表雙向同步設定（選用）

1. 前往 [Google Cloud Console](https://console.cloud.google.com/) 建立專案，啟用 **Google Sheets API** 與 **Google Drive API**。
2. 在 **OAuth 同意畫面** 新增測試使用者（或發佈），並在 **憑證 → 建立 OAuth 用戶端 ID（網頁應用程式）** 中，將「已授權的 JavaScript 來源」加入您的 GitHub Pages 網域（例如 `https://akira9478.github.io`）。
3. 開啟 Digest Inbox 右上角 **設定（齒輪）**，貼上您的 **Google OAuth Client ID**（或於 GitHub Repo Settings → Variables 新增 `VITE_GOOGLE_CLIENT_ID` 作為預設值），點擊「登入 Google 並建立 / 同步試算表」即可完成綁定。

## 本地開發

```bash
npm install
npm run dev
npm run build
```
