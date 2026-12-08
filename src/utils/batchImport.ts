import type { ItemType } from '../types';
import {
  cleanUrl,
  detectItemType,
  extractDomain,
  extractFirstUrl,
  formatShortTimestamp,
  isFacebookReelUrl,
} from './urlParser.ts';

export interface ImportCandidate {
  type: ItemType;
  title: string;
  url: string;
  domain: string;
  content_md: string;
  tags: string[];
  created_at: number;
}

/**
 * Fixes Facebook's well-known JSON export encoding quirk where UTF-8 bytes
 * are emitted as Latin-1 (\u00e4\u00b8\u00ad) code points.
 */
export function fixFacebookUtf8(str: string): string {
  if (!str || !/[\u0080-\u00ff]/.test(str) || /[\u0100-\uffff]/.test(str)) {
    return str;
  }
  try {
    const bytes = Uint8Array.from(str, (ch) => ch.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return str;
  }
}

function normalizeTimestamp(raw: unknown, fallback: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  // Unix seconds -> ms
  return num < 1_000_000_000_000 ? num * 1000 : num;
}

function buildFallbackTitle(type: ItemType, url: string, domain: string, ts: number): string {
  const timeLabel = formatShortTimestamp(ts);
  if (type === 'youtube') return `YouTube 影片 · ${timeLabel}`;
  if (type === 'instagram') {
    const isReel = /\/reels?\//i.test(url);
    return `Instagram ${isReel ? 'Reels' : '貼文'} · ${timeLabel}`;
  }
  if (type === 'facebook') {
    const isReel = isFacebookReelUrl(url);
    return `Facebook ${isReel ? 'Reels' : '珍藏'} · ${timeLabel}`;
  }
  return `${domain || '網頁文章'} · ${timeLabel}`;
}

function makeCandidate(
  rawUrl: string,
  rawTitle?: string,
  tags: string[] = [],
  createdAt = Date.now(),
  contentMd = ''
): ImportCandidate | null {
  const extracted = extractFirstUrl(rawUrl);
  if (!extracted) return null;
  const normalizedUrl = cleanUrl(extracted);
  const domain = extractDomain(normalizedUrl);
  const type = detectItemType(normalizedUrl);

  const cleanedTitle = rawTitle ? fixFacebookUtf8(rawTitle).replace(/\s+/g, ' ').trim() : '';
  const title = cleanedTitle || buildFallbackTitle(type, normalizedUrl, domain, createdAt);
  const normalizedTags = Array.from(
    new Set(
      tags
        .map((t) => fixFacebookUtf8(t).trim().replace(/^#/, ''))
        .filter((t) => Boolean(t) && t.length <= 40)
    )
  );

  return {
    type,
    title: title.slice(0, 140),
    url: normalizedUrl,
    domain,
    content_md: contentMd ? fixFacebookUtf8(contentMd).trim() : '',
    tags: normalizedTags,
    created_at: createdAt,
  };
}

/**
 * Deduplicates candidates by cleaned URL while merging any discovered tags.
 */
export function dedupeCandidates(candidates: ImportCandidate[]): ImportCandidate[] {
  const byUrl = new Map<string, ImportCandidate>();
  for (const cand of candidates) {
    const existing = byUrl.get(cand.url);
    if (!existing) {
      byUrl.set(cand.url, cand);
    } else {
      const mergedTags = Array.from(new Set([...existing.tags, ...cand.tags]));
      const betterTitle =
        existing.title.includes(' · ') && !cand.title.includes(' · ')
          ? cand.title
          : existing.title;
      byUrl.set(cand.url, { ...existing, title: betterTitle, tags: mergedTags });
    }
  }
  return Array.from(byUrl.values());
}

/**
 * Parses multi-line plain text (one URL per line, optionally with title/caption text).
 */
export function parseMultilineUrls(rawText: string, now = Date.now()): ImportCandidate[] {
  const lines = rawText.split(/\r?\n/);
  const results: ImportCandidate[] = [];

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const url = extractFirstUrl(trimmed);
    if (!url) return;

    const rest = trimmed.replace(url, '').replace(/^[-*•\d.)\s:：]+/, '').trim();
    const candidate = makeCandidate(url, rest || undefined, [], now - idx);
    if (candidate) results.push(candidate);
  });

  return dedupeCandidates(results);
}

/**
 * Parses Facebook's official "Download Your Information" JSON exports
 * (saved_items.json, saved_collections.json, saves_v2, label_values, string_map_data).
 */
export function parseFacebookSavedJson(jsonText: string, now = Date.now()): ImportCandidate[] {
  const parsed = JSON.parse(jsonText) as unknown;
  const results: ImportCandidate[] = [];

  function walk(node: unknown, inheritedTags: string[], inheritedTs: number): void {
    if (!node || typeof node !== 'object') return;

    if (Array.isArray(node)) {
      for (const item of node) {
        walk(item, inheritedTags, inheritedTs);
      }
      return;
    }

    const obj = node as Record<string, unknown>;
    const currentTs = obj.timestamp ? normalizeTimestamp(obj.timestamp, inheritedTs) : inheritedTs;

    // Detect collection / list name if this object wraps nested items
    const nextTags = [...inheritedTags];
    if (typeof obj.collection_name === 'string' && obj.collection_name.trim()) {
      nextTags.push(fixFacebookUtf8(obj.collection_name));
    }

    // Format 1: Classic Meta export (attachments -> data -> external_context)
    if (obj.external_context && typeof obj.external_context === 'object') {
      const ctx = obj.external_context as Record<string, unknown>;
      const rawUrl = typeof ctx.url === 'string' ? ctx.url : '';
      const rawName = typeof ctx.name === 'string' ? ctx.name : '';
      if (rawUrl) {
        const cand = makeCandidate(rawUrl, rawName, nextTags, currentTs);
        if (cand) results.push(cand);
        return;
      }
    }

    // Format 2: Meta string_map_data ({ "Saved on": { href, value, timestamp }, ... })
    if (obj.string_map_data && typeof obj.string_map_data === 'object') {
      const smd = obj.string_map_data as Record<string, unknown>;
      let foundUrl = '';
      let foundTitle = typeof obj.title === 'string' ? obj.title : '';
      let foundTs = currentTs;
      const localTags = [...nextTags];

      for (const [key, val] of Object.entries(smd)) {
        if (!val || typeof val !== 'object') continue;
        const entry = val as Record<string, unknown>;
        if (typeof entry.href === 'string' && entry.href.startsWith('http')) {
          foundUrl = entry.href;
        }
        if (typeof entry.value === 'string' && entry.value.trim()) {
          if (entry.value.startsWith('http') && !foundUrl) {
            foundUrl = entry.value;
          } else if (/collection|list|珍藏|收藏/i.test(key)) {
            localTags.push(entry.value);
          } else if (!foundTitle) {
            foundTitle = entry.value;
          }
        }
        if (entry.timestamp) {
          foundTs = normalizeTimestamp(entry.timestamp, foundTs);
        }
      }

      if (foundUrl) {
        const cand = makeCandidate(foundUrl, foundTitle, localTags, foundTs);
        if (cand) results.push(cand);
        return;
      }
    }

    // Format 3: Meta newer Accounts Center label_values array
    if (Array.isArray(obj.label_values)) {
      let foundUrl = '';
      let foundTitle = typeof obj.title === 'string' ? obj.title : '';
      const localTags = [...nextTags];

      const scanLabelValues = (entries: unknown[]) => {
        for (const entry of entries) {
          if (!entry || typeof entry !== 'object') continue;
          const lv = entry as Record<string, unknown>;
          const label = typeof lv.label === 'string' ? fixFacebookUtf8(lv.label) : '';
          const value = typeof lv.value === 'string' ? fixFacebookUtf8(lv.value) : '';

          if (value) {
            if (/^https?:\/\//i.test(value) && !foundUrl) {
              foundUrl = value;
            } else if (/collection|list|folder|珍藏|收藏/i.test(label)) {
              localTags.push(value);
            } else if (/title|name|標題|名稱/i.test(label) && !foundTitle) {
              foundTitle = value;
            }
          }
          if (Array.isArray(lv.dict)) scanLabelValues(lv.dict);
          if (Array.isArray(lv.vec)) {
            for (const v of lv.vec) {
              if (v && typeof v === 'object' && Array.isArray((v as Record<string, unknown>).dict)) {
                scanLabelValues((v as Record<string, unknown>).dict as unknown[]);
              }
            }
          }
        }
      };

      scanLabelValues(obj.label_values);
      if (foundUrl) {
        const cand = makeCandidate(foundUrl, foundTitle, localTags, currentTs);
        if (cand) results.push(cand);
        return;
      }
    }

    // Format 4: Direct { url / href, title / name } item or generic Read-it-later JSON
    const directUrl =
      typeof obj.url === 'string'
        ? obj.url
        : typeof obj.href === 'string'
          ? obj.href
          : typeof obj.uri === 'string'
            ? obj.uri
            : '';

    if (directUrl && /^https?:\/\//i.test(directUrl)) {
      const directTitle =
        typeof obj.title === 'string'
          ? obj.title
          : typeof obj.name === 'string'
            ? obj.name
            : '';
      const directTags = Array.isArray(obj.tags)
        ? [...nextTags, ...obj.tags.map((t) => String(t))]
        : nextTags;
      const directContent = typeof obj.content_md === 'string' ? obj.content_md : '';
      const cand = makeCandidate(directUrl, directTitle, directTags, currentTs, directContent);
      if (cand) results.push(cand);
      return;
    }

    // If this object is a collection container (has title/name AND an array of child items),
    // pass its title down as a tag for child items
    const containerTitle =
      typeof obj.name === 'string' && obj.name.trim()
        ? fixFacebookUtf8(obj.name)
        : typeof obj.title === 'string' && obj.title.trim()
          ? fixFacebookUtf8(obj.title)
          : '';

    const hasNestedArray = Object.values(obj).some((v) => Array.isArray(v));
    const childTags =
      containerTitle &&
      hasNestedArray &&
      !/^You saved|已儲存|珍藏項目/i.test(containerTitle) &&
      containerTitle.length <= 32
        ? [...nextTags, containerTitle]
        : nextTags;

    // Also capture classic saves_v2 wrapper title when external_context has no name
    if (Array.isArray(obj.attachments) && typeof obj.title === 'string') {
      const beforeCount = results.length;
      walk(obj.attachments, nextTags, currentTs);
      const fallbackTitle = fixFacebookUtf8(obj.title)
        .replace(/^You saved\s+/i, '')
        .trim();
      for (let i = beforeCount; i < results.length; i++) {
        if (results[i].title.includes(' · ') && fallbackTitle) {
          results[i] = { ...results[i], title: fallbackTitle.slice(0, 140) };
        }
      }
      return;
    }

    for (const value of Object.values(obj)) {
      if (value && typeof value === 'object') {
        walk(value, childTags, currentTs);
      }
    }
  }

  walk(parsed, [], now);
  return dedupeCandidates(results);
}

/**
 * Parses standard Netscape Bookmark HTML exported from Chrome / Edge / Firefox / Safari.
 */
export function parseBookmarkHtml(htmlText: string, now = Date.now()): ImportCandidate[] {
  const results: ImportCandidate[] = [];

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(htmlText, 'text/html');
    const links = Array.from(doc.querySelectorAll('a[href]'));
    links.forEach((a, idx) => {
      const href = a.getAttribute('href') || '';
      if (!/^https?:\/\//i.test(href)) return;
      const title = a.textContent?.trim() || '';
      const addDate = a.getAttribute('add_date');
      const ts = addDate ? normalizeTimestamp(addDate, now - idx) : now - idx;

      // Look for nearest enclosing folder <H3>
      const folderEl = a.closest('dl')?.previousElementSibling;
      const folderName =
        folderEl && folderEl.tagName === 'H3' ? folderEl.textContent?.trim() || '' : '';
      const tags =
        folderName && !/^(Bookmarks Bar|書籤列|Bookmarks|其他書籤)$/i.test(folderName)
          ? [folderName]
          : [];

      const cand = makeCandidate(href, title, tags, ts);
      if (cand) results.push(cand);
    });
    return dedupeCandidates(results);
  }

  // Fallback regex parser (for Node test environments without DOMParser)
  const regex = /<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([^<]*)<\/a>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = regex.exec(htmlText)) !== null) {
    const cand = makeCandidate(match[1], match[2], [], now - idx++);
    if (cand) results.push(cand);
  }
  return dedupeCandidates(results);
}
