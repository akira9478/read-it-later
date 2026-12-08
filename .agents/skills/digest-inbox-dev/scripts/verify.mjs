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

// 3. Verify Multi-Provider Cloud Sync contracts (GitHub Gist, Supabase, Google Sheets)
step('3/4 檢查多平台雲端同步契約（Gist / Supabase / Google Sheets）');
const gistSource = readFileSync(resolve(rootDir, 'src/services/gistSync.ts'), 'utf8');
assert.ok(gistSource.includes('public: false'), 'gistSync.ts 必須建立私密 Secret Gist');
assert.ok(gistSource.includes('read-it-later-db.json'), 'gistSync.ts 必須使用 read-it-later-db.json');

const supabaseSource = readFileSync(resolve(rootDir, 'src/services/supabaseSync.ts'), 'utf8');
assert.ok(supabaseSource.includes('enable row level security'), 'supabaseSync.ts SQL 必須啟用 RLS');
assert.ok(supabaseSource.includes('auth.uid() = user_id'), 'supabaseSync.ts RLS 必須限制為個人資料');

const googleSource = readFileSync(resolve(rootDir, 'src/services/googleSync.ts'), 'utf8');
assert.ok(
  googleSource.includes('https://www.googleapis.com/auth/drive.file'),
  'googleSync.ts 必須使用最小權限 Scope: drive.file'
);
console.log('✓ 三大雲端同步服務契約檢查通過');

// 4. Run core pure-function assertions (URL cleaning, FB Reels, expiry, sorting, LWW merge)
step('4/4 驗證網址清洗、FB Reels、提醒樣式、排序與 LWW 合併核心邏輯');
const urlParser = await import(pathToFileURL(resolve(rootDir, 'src/utils/urlParser.ts')).href);
const expiry = await import(pathToFileURL(resolve(rootDir, 'src/utils/expiry.ts')).href);
const syncMerge = await import(pathToFileURL(resolve(rootDir, 'src/services/syncMerge.ts')).href);
const pairing = await import(pathToFileURL(resolve(rootDir, 'src/utils/pairing.ts')).href);
const batchImport = await import(pathToFileURL(resolve(rootDir, 'src/utils/batchImport.ts')).href);

// IG share text with Chinese caption & tracking params
const ig = urlParser.parseQuickAddInput(
  '必看教學！ https://www.instagram.com/reel/C8abc123XYZ/?igsh=abc&utm_source=ig_web_copy_link 分享給你'
);
assert.equal(ig.type, 'instagram');
assert.equal(ig.url, 'https://www.instagram.com/reel/C8abc123XYZ/');
assert.equal(ig.domain, 'instagram.com');

// Facebook Reels tracking params cleanup & detection
const fb = urlParser.parseQuickAddInput(
  'https://www.facebook.com/reel/123456789012345/?mibextid=abc&rdid=xyz&fbclid=999'
);
assert.equal(fb.type, 'facebook');
assert.equal(fb.url, 'https://www.facebook.com/reel/123456789012345/');
assert.equal(fb.domain, 'facebook.com');
assert.equal(urlParser.isFacebookReelUrl(fb.url), true);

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

// LWW Merge & sync_state stripping
const local = [
  {
    id: '1',
    type: 'article',
    title: 'Local Newer',
    url: 'https://a.com',
    domain: 'a.com',
    content_md: '',
    tags: [],
    status: 'inbox',
    due_at: 0,
    created_at: 100,
    updated_at: 300,
    deleted: false,
    sync_state: 'dirty',
  },
  {
    id: '2',
    type: 'note',
    title: 'Local Older',
    url: '',
    domain: '',
    content_md: '',
    tags: [],
    status: 'inbox',
    due_at: 0,
    created_at: 100,
    updated_at: 150,
    deleted: false,
    sync_state: 'synced',
  },
];
const remote = [
  { ...local[0], title: 'Remote Older', updated_at: 200, sync_state: 'synced' },
  { ...local[1], title: 'Remote Newer', updated_at: 250, sync_state: 'synced' },
  { ...local[1], id: '3', title: 'Remote Only', created_at: 200, updated_at: 200, sync_state: 'synced' },
];
const { merged, pulledCount, pushedCount } = syncMerge.mergeItemsLWW(local, remote);
assert.equal(merged.length, 3);
assert.equal(pulledCount, 2);
assert.equal(pushedCount, 1);
assert.equal(merged.find((i) => i.id === '1').title, 'Local Newer');
assert.equal(merged.find((i) => i.id === '2').title, 'Remote Newer');
assert.equal('sync_state' in syncMerge.toCloudRecord(merged[0]), false);

// Cross-device #pair link round-trip
const pairPayload = pairing.buildPairingPayload('gist', {
  autoSync: true,
  githubToken: 'ghp_test_token_12345',
  gistId: 'abc123gist',
  supabaseUrl: '',
  supabaseAnonKey: '',
  googleClientId: '',
  spreadsheetId: '',
});
assert.ok(pairPayload);
const pairLink = pairing.createPairingLink('https://akira9478.github.io/read-it-later/', pairPayload);
assert.ok(pairLink.includes('#pair='));
assert.ok(!pairLink.includes('?pair='));
const decodedPair = pairing.parsePairingHash(new URL(pairLink).hash);
assert.equal(decodedPair.provider, 'gist');
assert.equal(decodedPair.githubToken, 'ghp_test_token_12345');
assert.equal(decodedPair.gistId, 'abc123gist');

// Facebook Mojibake UTF-8 decoding + Saved JSON + Bookmarks HTML + Multiline URLs
assert.equal(batchImport.fixFacebookUtf8('\u00e7\u008f\u008d\u00e8\u0097\u008f'), '珍藏');
assert.equal(batchImport.fixFacebookUtf8('正常中文'), '正常中文');

const mockFbJson = JSON.stringify({
  saves_v2: [
    {
      timestamp: 1700000000,
      title: 'You saved \u00e5\u0089\u008d\u00e7\u00ab\u00af\u00e6\u0095\u0099\u00e5\u00ad\u00b8',
      attachments: [
        {
          data: [
            {
              external_context: {
                name: '\u00e5\u0089\u008d\u00e7\u00ab\u00af\u00e6\u0095\u0099\u00e5\u00ad\u00b8 Reels',
                url: 'https://www.facebook.com/reel/555666777/?mibextid=track123',
              },
            },
          ],
        },
      ],
    },
    {
      title: 'Saved via string_map_data',
      string_map_data: {
        'Saved on': {
          href: 'https://youtu.be/dQw4w9WgXcQ?si=stripme',
          value: 'YT Demo',
          timestamp: 1700000100,
        },
        Collection: { value: '\u00e5\u00ad\u00b8\u00e7\u00bf\u0092' },
      },
    },
  ],
});
const fbImported = batchImport.parseFacebookSavedJson(mockFbJson);
assert.equal(fbImported.length, 2);
assert.equal(fbImported[0].type, 'facebook');
assert.equal(fbImported[0].title, '前端教學 Reels');
assert.equal(fbImported[0].url, 'https://www.facebook.com/reel/555666777/');
assert.equal(fbImported[1].type, 'youtube');
assert.equal(fbImported[1].url, 'https://youtu.be/dQw4w9WgXcQ');
assert.deepEqual(fbImported[1].tags, ['學習']);

const multiImported = batchImport.parseMultilineUrls(
  '第一篇 https://example.com/a?utm_source=fb\nhttps://example.com/a\nhttps://instagram.com/reel/XYZ/?igsh=1'
);
assert.equal(multiImported.length, 2);
assert.equal(multiImported[0].title, '第一篇');

const htmlImported = batchImport.parseBookmarkHtml(
  '<DT><A HREF="https://web.dev/articles/indexeddb">IndexedDB Guide</A>'
);
assert.equal(htmlImported.length, 1);
assert.equal(htmlImported[0].title, 'IndexedDB Guide');

console.log('✓ 核心邏輯、LWW 同步、跨裝置配對與 FB 珍藏批次匯入測試全部通過');
console.log('\n✅ Read-it-later 驗證全部通過，可安全發佈至 GitHub Pages！');
