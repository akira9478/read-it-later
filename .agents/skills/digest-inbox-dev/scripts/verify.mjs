#!/usr/bin/env node
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const rootDir = resolve(process.cwd());

function step(label) {
  console.log(`\n▶ ${label}`);
}

// 1. Run TypeScript check + Vite build
step('1/4 執行 TypeScript 檢查與 Vite 正式建置 (npm run build)');
execSync('npm run build', { cwd: rootDir, stdio: 'inherit' });

// 2. Verify GitHub Pages & PWA build outputs
step('2/4 檢查 dist/ 與 GitHub Pages / PWA 必備產物');
const requiredFiles = [
  'dist/index.html',
  'dist/.nojekyll',
  'dist/manifest.webmanifest',
  'dist/sw.js',
  'dist/icon.svg',
  '.github/workflows/deploy.yml',
];

for (const relPath of requiredFiles) {
  const fullPath = resolve(rootDir, relPath);
  assert.ok(existsSync(fullPath), `缺少必要檔案：${relPath}`);
}

const builtHtml = readFileSync(resolve(rootDir, 'dist/index.html'), 'utf8');
assert.ok(
  !/(?:src|href)=["']\/(?!\/)/.test(builtHtml),
  'dist/index.html 含有以 / 開頭的絕對路徑，部署至 GitHub Pages 子路徑時會 404！請確認 vite.config.ts 的 base 為 "./"。'
);
console.log('✓ dist/ 產物與相對路徑檢查通過');

// 3. Verify 12-column header contract in googleSync.ts
step('3/4 檢查 Google Sheet 12 欄 Schema 定義');
const googleSyncSource = readFileSync(resolve(rootDir, 'src/services/googleSync.ts'), 'utf8');
const expectedHeaders = [
  'id',
  'type',
  'title',
  'url',
  'domain',
  'content_md',
  'tags',
  'status',
  'due_at',
  'created_at',
  'updated_at',
  'deleted',
];
for (const col of expectedHeaders) {
  assert.ok(
    googleSyncSource.includes(`'${col}'`),
    `googleSync.ts 缺少欄位定義：${col}`
  );
}
assert.ok(
  googleSyncSource.includes('https://www.googleapis.com/auth/drive.file'),
  'googleSync.ts 必須使用最小權限 Scope: drive.file'
);
console.log('✓ 12 欄 Schema 與 OAuth Scope 檢查通過');

// 4. Run core pure-function assertions
step('4/4 驗證網址清洗、保鮮期計算與排序核心邏輯');
const urlParser = await import(pathToFileURL(resolve(rootDir, 'src/utils/urlParser.ts')).href);
const expiry = await import(pathToFileURL(resolve(rootDir, 'src/utils/expiry.ts')).href);

// IG share text with Chinese caption & tracking params
const ig = urlParser.parseQuickAddInput(
  '必看教學！ https://www.instagram.com/reel/C8abc123XYZ/?igsh=abc&utm_source=ig_web_copy_link 分享給你'
);
assert.equal(ig.type, 'instagram');
assert.equal(ig.url, 'https://www.instagram.com/reel/C8abc123XYZ/');
assert.equal(ig.domain, 'instagram.com');

// YouTube tracking params & Video ID
const yt = urlParser.parseQuickAddInput(
  'https://youtu.be/dQw4w9WgXcQ?si=track123&t=30&fbclid=xyz'
);
assert.equal(yt.type, 'youtube');
assert.equal(yt.url, 'https://youtu.be/dQw4w9WgXcQ?t=30');
assert.equal(urlParser.extractYouTubeVideoId(yt.url), 'dQw4w9WgXcQ');
assert.equal(yt.needsYoutubeOEmbed, true);

// Note fallback
const note = urlParser.parseQuickAddInput(
  '這是一段不含任何網址的純文字筆記內容，用來測試標題自動截取四十個字元並將全文寫入內容欄位的功能。'
);
assert.equal(note.type, 'note');
assert.equal(note.url, '');
assert.ok(note.title.length <= 41);

// Expiry states
const now = 1_800_000_000_000;
assert.equal(expiry.getExpiryInfo(0, now).label, '📌 常駐');
assert.equal(expiry.getExpiryInfo(now + 6 * expiry.DAY_MS, now).label, '⏳ 剩 6 天');
assert.equal(expiry.getExpiryInfo(now + 2 * expiry.DAY_MS, now).label, '⏳ 剩 2 天');
assert.equal(expiry.getExpiryInfo(now + 6 * 3600_000, now).label, '🔥 今天到期');
assert.equal(expiry.getExpiryInfo(now - 3 * expiry.DAY_MS, now).label, '⚠️ 逾期 3 天');
assert.equal(expiry.getExpiryInfo(now - 3 * expiry.DAY_MS, now).isOverdue, true);

// Sort modes
const sample = [
  { id: 'perm', due_at: 0, created_at: now - 1000, updated_at: now, status: 'inbox' },
  { id: 'overdue', due_at: now - expiry.DAY_MS, created_at: now - 5000, updated_at: now, status: 'inbox' },
  { id: 'soon', due_at: now + expiry.DAY_MS, created_at: now - 2000, updated_at: now, status: 'inbox' },
];
assert.deepEqual(
  expiry.sortDigestItems(sample, 'urgency', now).map((i) => i.id),
  ['overdue', 'soon', 'perm']
);
assert.deepEqual(
  expiry.sortDigestItems(sample, 'freshness', now).map((i) => i.id),
  ['perm', 'soon', 'overdue']
);

console.log('✓ 核心邏輯測試全部通過');
console.log('\n✅ Digest Inbox 驗證全部通過，可安全發佈至 GitHub Pages！');
