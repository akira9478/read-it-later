# Digest Inbox Schema、保鮮期與同步細則

## 1. Google Sheet A–L 欄與 IndexedDB 對應表

| 欄 | 欄位名稱 | 型別 | 轉換與規則 |
| --- | --- | --- | --- |
| A | `id` | `string` | UUID 主鍵 |
| B | `type` | `'youtube' \| 'instagram' \| 'article' \| 'note'` | 依網址網域分類；無網址則為 `note` |
| C | `title` | `string` | YouTube 背景補抓 oEmbed；其餘為網域/類型 + 時間或筆記前 40 字 |
| D | `url` | `string` | 移除追蹤參數後的乾淨網址；`note` 為 `""` |
| E | `domain` | `string` | 去除 `www.` 之來源網域；`note` 為 `""` |
| F | `content_md` | `string` | Markdown 筆記（支援多行純文字） |
| G | `tags` | `string[]` ↔ `string` | 試算表存逗號分隔（`前端,架構`），讀取時 split/trim |
| H | `status` | `'inbox' \| 'done'` | 待消化 / 已消化 |
| I | `due_at` | `number` | 到期毫秒時間戳；`0` 代表常駐 |
| J | `created_at` | `number` | 建立毫秒時間戳 |
| K | `updated_at` | `number` | 最後修改毫秒時間戳（LWW 衝突裁決依據） |
| L | `deleted` | `boolean` | 軟刪除標記（試算表寫入原生布林 `TRUE`/`FALSE`） |

> 本機 IndexedDB 額外包含 `sync_state: 'synced' | 'dirty'`，**不上傳至試算表**。

## 2. 網址提取與追蹤參數清洗

- 提取正則：`https?://[^\s<>"{}|\\^`[\]]+`（並去除結尾誤黏的中文/英文標點）。
- 移除查詢參數：`igsh`、`igshid`、`si`、`fbclid`、`gclid`、`mc_cid`、`mc_eid`、`spm` 與所有 `utm_*`。
- 不得移除功能性參數（例如 YouTube 的 `v`、`t`、`list`）。

## 3. 保鮮期計算規則（`src/utils/expiry.ts`）

- `due_at === 0` → `📌 常駐`
- 剩餘 > 3 天 → `⏳ 剩 X 天`（中性灰）
- 剩餘 1–3 天 → `⏳ 剩 X 天`（琥珀橘）
- 剩餘 ≤ 24 小時（未逾期） → `🔥 今天到期`（紅底）
- `now > due_at` → `⚠️ 逾期 X 天`（紅底警示 + 未展開列 `opacity-65`，絕不刪除）

## 4. Google Sheets 雙向同步協議（`src/services/googleSync.ts`）

1. Scope：`https://www.googleapis.com/auth/drive.file`。
2. 試算表名稱：`Digest_Inbox_DB`（先檢查設定中的 `spreadsheetId`，否則透過 Drive API 搜尋現有同名試算表，仍無則建立並寫入 `A1:L1` 標題列）。
3. 同步流程：
   - `spreadsheets.values.get` 讀取 `A2:L`（`valueRenderOption=UNFORMATTED_VALUE`）。
   - 以 `id` 合併本機（含軟刪除）與雲端資料：雙邊皆存在時取 `updated_at` 較新者，單邊獨有則補齊至另一邊。
   - 全量寫回 IndexedDB（`sync_state: 'synced'`）。
   - 單次 `spreadsheets.values.update`（`valueInputOption=RAW`）將標題列 + 合併結果覆寫回 `A1:L{N}`。
