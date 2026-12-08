# Read-it-later 資料結構、提醒樣式與 GitHub Gist 同步細則

## 1. 12 欄核心資料結構（IndexedDB ↔ Secret Gist JSON）

| 欄位 | 型別 | 說明 |
| --- | --- | --- |
| `id` | `string` | UUID 主鍵 |
| `type` | `'youtube' \| 'instagram' \| 'facebook' \| 'article' \| 'note'` | 依網域自動辨識，無網址則為 `note` |
| `title` | `string` | 標題（YouTube 留空自動 oEmbed 補抓） |
| `url` | `string` | 移除追蹤參數後的乾淨網址；`note` 為 `""` |
| `domain` | `string` | 去除 `www.` 之來源網域；`note` 為 `""` |
| `content_md` | `string` | Markdown 筆記內容 |
| `tags` | `string[]` | 標籤陣列 |
| `status` | `'inbox' \| 'done'` | 未完成列表 / 已完成 |
| `due_at` | `number` | 到期毫秒時間戳；`0` 代表常駐 |
| `created_at` | `number` | 建立毫秒時間戳 |
| `updated_at` | `number` | 最後修改毫秒時間戳（LWW 合併依據） |
| `deleted` | `boolean` | 軟刪除標記 |

> 本機 IndexedDB 額外包含 `sync_state: 'synced' | 'dirty'`，**上傳 Gist 前必須剔除**。

## 2. 網址提取與追蹤參數清洗

- 提取正則：`https?://[^\s<>"{}|\\^`[\]]+`（去除結尾誤黏標點）。
- 移除查詢參數：`igsh`、`igshid`、`si`、`fbclid`、`gclid`、`mc_cid`、`mc_eid`、`spm`、`mibextid`、`rdid`、`share_url` 與所有 `utm_*`。
- 保留功能性參數（例如 YouTube 的 `v`、`t`、`list`）。

## 3. 提醒期限視覺樣式規則（`src/utils/expiry.ts`）

- `due_at === 0` → `📌 常駐`
- 剩餘 > 3 天 → `⏳ 剩 X 天`（中性灰）
- 剩餘 1–3 天 → `⏳ 剩 X 天`（左側琥珀線＋琥珀字）
- 剩餘 ≤ 24 小時（未逾期） → `🔥 今天到期`（左側紅線＋紅字）
- `now > due_at` → `⚠️ 逾期 X 天`（左側紅線＋淡紅底＋紅字＋未選取列 `opacity-65`，絕不自動刪除）

## 4. GitHub Gist 私密雙向同步協議（`src/services/gistSync.ts`）

1. 權限：使用者各自的 GitHub Personal Access Token（僅需 `gist` 權限），存於本機 IndexedDB。
2. 檔名：`read-it-later-db.json`（`public: false` Secret Gist）。
3. 同步流程：
   - 依序嘗試以已儲存 `gistId` 讀取 → 搜尋帳號下含 `read-it-later-db.json` 的現有 Gist → 建立新的私密 Gist。
   - 讀取遠端 JSON（若 `truncated` 則透過 `raw_url` 拉取完整內容）。
   - 以 `id` 進行 `updated_at` Last-Write-Wins 雙向合併。
   - 寫回本機 IndexedDB（標記 `sync_state: 'synced'`），並以 `PATCH /gists/{id}` 寫回純淨 12 欄 JSON（不含 `sync_state`）。
