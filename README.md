# Read-it-later

零後端、純前端的稍後閱讀與筆記管理工具（支援部署於 **GitHub Pages** 與 **PWA** 離線使用），採用類似 **Omnivore** 的 Admin Page 左側導覽＋單純列表＋右側閱讀與筆記分割視圖設計。

## 核心特色

- **Admin Page 介面架構（參考 Omnivore）**：左側導覽欄管理 `全部列表`、`已完成`、類型篩選（YouTube / Instagram / 網頁文章 / 純筆記）與標籤列表；中央呈現單純乾淨的列表；點擊任一項目即於右側開啟預覽與 Markdown 筆記面板（支援全寬切換與深淺色主題）。
- **極低摩擦新增連結**：右上 `[ + 貼上網址 ]`、桌機全域 `Ctrl/Cmd + V`、以及 `/?add={encoded_url}`（iOS 捷徑 / 書籤小工具），自動清洗追蹤參數（`igsh`、`igshid`、`si`、`utm_*`、`fbclid` 等）、偵測重複網址，純文字自動轉為筆記，YouTube 背景透過免金鑰 oEmbed 補抓真實片名。
- **提醒期限純樣式標示（不拆分類、不刪除）**：單一列表不額外切出「保鮮期內／已逾期」等分類，改以視覺樣式提示——快到期顯示琥珀色、今日到期與逾期以**紅色左側標示線與紅字**提醒並微調透明度（懸停或選取恢復正常），單列即可按 `[+7d]` 或 `[∞]` 快速調整。
- **內嵌預覽與 AI 快捷整理（零 API Key）**：支援 YouTube `youtube-nocookie.com` 內嵌、Instagram 貼文 / Reels 內嵌、內建 `marked` + `DOMPurify` Markdown 編輯器（編輯 / 預覽 / 並排，500ms 自動儲存），以及一鍵開啟 ChatGPT、複製指令開 Gemini、複製網址開 NotebookLM。
- **Local-first + Google Sheets 雙向同步**：本機以 IndexedDB（`Dexie.js`）離線秒開；可各自綁定自己的 Google 帳號（最小權限 `drive.file`），自動建立試算表並以 `updated_at` 進行 Last-Write-Wins 全表同步。

## GitHub Pages 部署方式

本專案已內建 [.github/workflows/deploy.yml](.github/workflows/deploy.yml)：

1. 將程式碼推送至 GitHub 的 `main` 分支。
2. 前往 GitHub Repository 的 **Settings → Pages**。
3. 在 **Build and deployment → Source** 選擇 **GitHub Actions**。
4. 等待部署 workflow 完成，即可透過 `https://<你的帳號>.github.io/read-it-later/` 開啟服務。

## Google 試算表雙向同步設定（選用）

1. 前往 [Google Cloud Console](https://console.cloud.google.com/) 建立專案，啟用 **Google Sheets API** 與 **Google Drive API**。
2. 在 **憑證 → 建立 OAuth 用戶端 ID（網頁應用程式）** 中，將「已授權的 JavaScript 來源」加入您的 GitHub Pages 網域（例如 `https://akira9478.github.io`）。
3. 開啟 Read-it-later 左下角 **系統設定**，貼上 **Google OAuth Client ID**（或於 GitHub Repo Settings → Variables 新增 `VITE_GOOGLE_CLIENT_ID` 作為預設值），點擊「登入 Google 並建立 / 同步試算表」即可。

## 本地開發

```bash
npm install
npm run dev
npm run build
```
