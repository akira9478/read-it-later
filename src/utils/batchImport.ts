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

function normalizeTimestamp(raw: unknown, fallback: number): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return fallback;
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
    return `Facebook ${isReel ? 'Reels' : '影片'} · ${timeLabel}`;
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

  const cleanedTitle = rawTitle ? rawTitle.replace(/\s+/g, ' ').trim() : '';
  const title = cleanedTitle || buildFallbackTitle(type, normalizedUrl, domain, createdAt);
  const normalizedTags = Array.from(
    new Set(
      tags
        .map((t) => t.trim().replace(/^#/, ''))
        .filter((t) => Boolean(t) && t.length <= 40)
    )
  );

  return {
    type,
    title: title.slice(0, 140),
    url: normalizedUrl,
    domain,
    content_md: contentMd.trim(),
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

  const regex = /<a\b[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>([^<]*)<\/a>/gi;
  let match: RegExpExecArray | null;
  let idx = 0;
  while ((match = regex.exec(htmlText)) !== null) {
    const cand = makeCandidate(match[1], match[2], [], now - idx++);
    if (cand) results.push(cand);
  }
  return dedupeCandidates(results);
}
