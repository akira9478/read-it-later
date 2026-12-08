# Read-it-later

零後端、純前端的稍後閱讀與筆記管理工具（支援部署於 **GitHub Pages** 與 **PWA** 離線使用），採用類似 **Omnivore** 的 Admin Page 左側導覽＋單純列表＋右側閱讀與筆記分割視圖設計。

## 核心特色

- **Admin Page 介面架構（參考 Omnivore）**：左側導覽欄管理 `全部列表`、`已完成`、類型篩選（YouTube / Instagram / 網頁文章 / 純筆記）與標籤列表；中央呈現單純乾淨的列表；點擊任一項目即於右側開啟預覽與 Markdown 筆記面板（支援全寬切換，頂部內建無閃爍日間／夜間切換開關）。
- **快速加入 & 完整新增表單**：
  - **`快速加入`**：優先檢查剪貼簿權限與內容並一鍵加入；若未授權或剪貼簿為空，會自動開啟新增對話框。
  - **`+ 新增`**：支援「連結（YouTube / IG / 文章）」與「純筆記（Markdown）」兩種模式，可一次填寫網址、標題、標籤、提醒期限與 Markdown 筆記。
  - 同時支援桌機全域 `Ctrl/Cmd + V` 與 `/?add={encoded_url}`（iOS 捷徑 / 書籤小工具），自動清洗追蹤參數並偵測重複網址。
- **提醒期限純樣式標示（不拆分類、不刪除）**：單一列表不切分保鮮期頁籤，改以樣式呈現——快到期顯示琥珀色、今日到期與逾期以**紅色左側標示線與紅字**提醒並微降透明度（絕不自動刪除）；完成項目透過明確的 `完成` 按鈕移至「已完成」（附復原提示）。
- **內嵌預覽與 AI 快捷整理（零 API Key）**：支援 YouTube `youtube-nocookie.com` 內嵌與 oEmbed 補抓片名、Instagram 貼文 / Reels 內嵌、內建 `marked` + `DOMPurify` Markdown 編輯器，以及一鍵開啟 ChatGPT、複製指令開 Gemini、複製網址開 NotebookLM。
- **Local-first + Google Sheets 雙向同步**：本機以 IndexedDB（`Dexie.js`）離線秒開；可綁定使用者自己的 Google 帳號（最小權限 `drive.file`），自動建立試算表並以 `updated_at` 進行 Last-Write-Wins 全表同步。

## GitHub Pages 部署方式

本專案已內建 [.github/workflows/deploy.yml](.github/workflows/deploy.yml)：

1. 將程式碼推送至 GitHub 的 `main` 分支。
2. 前往 GitHub Repository 的 **Settings → Pages**。
3. 在 **Build and deployment → Source** 選擇 **GitHub Actions**。
4. 等待部署 workflow 完成，即可透過 `https://<你的帳號>.github.io/read-it-later/` 開啟服務。

## Google OAuth 2.0 申請教學（啟用 Google 試算表同步）

> 本設定完全免費，僅需操作一次；應用程式只要求最小權限 `drive.file`，無法存取您 Google 雲端上的其他檔案。

1. **建立專案**：前往 [Google Cloud Console](https://console.cloud.google.com/)，點左上角專案選單 →「新增專案」（例如命名 `read-it-later`）。
2. **啟用 API**：左側選單進入「API 和服務 → 程式庫」，搜尋並分別啟用 **Google Sheets API** 與 **Google Drive API**。
3. **設定 OAuth 同意畫面（關鍵步驟）**：進入「Google Auth Platform / OAuth 同意畫面」，目標對象選擇「外部（External）」，並務必在 **測試使用者（Test users）** 加入您自己的 Gmail（否則登入時會遇到 `403 access_denied`）。
4. **建立 OAuth Client ID**：前往「憑證 → 建立憑證 → OAuth 用戶端 ID」→ 應用程式類型選擇 **網頁應用程式** → 在 **已授權的 JavaScript 來源** 加入您的網域（注意不可加結尾斜線或子路徑）：
   - GitHub Pages：`https://<你的帳號>.github.io`
   - 本機開發測試：`http://localhost:5173`
5. **貼上 Client ID 並連線**：複製以 `.apps.googleusercontent.com` 結尾的 Client ID，貼到 Read-it-later 左下角 **系統設定** 中（或於 GitHub Repo Settings → Variables 新增 `VITE_GOOGLE_CLIENT_ID`），按下「登入 Google 並建立 / 同步試算表」即完成。

## 本地開發

```bash
npm install
npm run dev
npm run build
```
