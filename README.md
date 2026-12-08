# Read-it-later

零後端、純前端的稍後閱讀與筆記管理工具（支援部署於 **GitHub Pages** 與 **PWA** 離線使用），採用參考 **Omnivore** 的 Admin Page 左側導覽＋單純列表＋右側閱讀與筆記分割視圖設計。

## 核心特色

- **Admin Page 介面架構（參考 Omnivore）**：左側導覽欄管理 `全部列表`、`已完成`、類型篩選（YouTube / Instagram / FB Reels / 網頁文章 / 純筆記）與標籤列表；中央呈現單純列表；點擊任一項目即於右側開啟預覽、可編輯網址列與 Markdown 筆記面板（支援全寬切換，頂部提供無閃爍日間／夜間圖示開關）。
- **快速加入 & 完整新增表單**：
  - **`快速加入`**：優先檢查剪貼簿權限與內容並一鍵加入；若未授權或剪貼簿為空，自動開啟新增對話框。
  - **`+ 新增`**：支援「連結（YouTube / IG / FB Reels / 文章）」與「純筆記（Markdown）」兩種模式，一次填寫網址、標題、標籤、提醒期限與筆記。
  - 支援桌機全域 `Ctrl/Cmd + V` 與 `/?add={encoded_url}`（iOS 捷徑 / 書籤小工具），自動清洗追蹤參數並偵測重複網址。
- **提醒期限純樣式標示（不拆分類、不刪除）**：快到期顯示琥珀色、今日到期與逾期以**紅色左側標示線與紅字**提醒並微降透明度（絕不自動刪除）；完成項目透過明確的 `完成` 按鈕移至「已完成」（附復原提示）。
- **內嵌預覽與 AI 快捷整理（零 API Key）**：支援 YouTube `youtube-nocookie.com` 內嵌與 oEmbed 補抓片名、Instagram 貼文 / Reels 內嵌、Facebook Reels 內嵌、內建 `marked` + `DOMPurify` Markdown 編輯器，以及一鍵開啟 ChatGPT、複製指令開 Gemini、複製網址開 NotebookLM。
- **Local-first + 三種雲端同步機制自由切換**（共用 `updated_at` Last-Write-Wins 雙向合併 + 3 秒節流自動同步 + 本機 JSON 備份）：
  1. **GitHub Gist（最快速・個人隔離）**：點擊設定內連結 20 秒產生 `gist` 權限 Token，自動建立個人私密 Secret Gist（`read-it-later-db.json`）。
  2. **Supabase（雲端 Postgres + OAuth / Magic Link 免密碼登入 + RLS）**：支援 GitHub / Google OAuth 一鍵登入與免密碼信箱連結，搭配 RLS 資料列隔離（雲端設定頁內建一鍵複製建表 SQL、Redirect URL 與 Callback URL；亦可透過 GitHub Repo Variables 預先設定 `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`）。
  3. **Google Sheets（試算表同步）**：使用最小權限 `drive.file`，自動建立 `Digest_Inbox_DB` 12 欄試算表同步。

## GitHub Pages 部署方式

本專案已內建 [.github/workflows/deploy.yml](.github/workflows/deploy.yml)：

1. 將程式碼推送至 GitHub 的 `main` 分支。
2. 前往 GitHub Repository 的 **Settings → Pages**。
3. 在 **Build and deployment → Source** 選擇 **GitHub Actions**。
4. （選用）若想讓訪客免貼設定直接登入您的 Supabase 或 Google OAuth，可在 **Settings → Secrets and variables → Actions → Variables** 填入 `VITE_SUPABASE_URL`、`VITE_SUPABASE_ANON_KEY` 或 `VITE_GOOGLE_CLIENT_ID`。
5. 等待部署 workflow 完成，即可透過 `https://<你的帳號>.github.io/read-it-later/` 開啟服務。

## 本地開發

```bash
npm install
npm run dev
npm run build
```
