import type { ItemType } from '../types';

const URL_REGEX = /https?:\/\/[^\s<>"{}|\\^`[\]]+/i;
const TRAILING_PUNCTUATION_REGEX = /[),.;!?。，、；！？】》」』]+$/;

const TRACKING_PARAMS = new Set([
  'igsh',
  'igshid',
  'si',
  'fbclid',
  'gclid',
  'mc_cid',
  'mc_eid',
  'spm',
  'mibextid',
  'rdid',
  'share_url',
]);

export interface ParsedQuickInput {
  type: ItemType;
  title: string;
  url: string;
  domain: string;
  content_md: string;
  needsYoutubeOEmbed: boolean;
}

export function formatShortTimestamp(timestamp: number): string {
  const d = new Date(timestamp);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} ${hh}:${min}`;
}

export function extractFirstUrl(rawText: string): string | null {
  const match = rawText.match(URL_REGEX);
  if (!match) return null;
  const cleaned = match[0].replace(TRAILING_PUNCTUATION_REGEX, '');
  try {
    new URL(cleaned);
    return cleaned;
  } catch {
    return null;
  }
}

export function cleanUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    const paramsToDelete: string[] = [];
    parsed.searchParams.forEach((_, key) => {
      const lower = key.toLowerCase();
      if (TRACKING_PARAMS.has(lower) || lower.startsWith('utm_')) {
        paramsToDelete.push(key);
      }
    });
    paramsToDelete.forEach((key) => parsed.searchParams.delete(key));
    return parsed.toString();
  } catch {
    return rawUrl.trim();
  }
}

export function extractDomain(urlStr: string): string {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    return host.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function extractYouTubeVideoId(urlStr: string): string | null {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : id || null;
    }

    if (
      host === 'youtube.com' ||
      host === 'm.youtube.com' ||
      host === 'music.youtube.com' ||
      host === 'youtube-nocookie.com'
    ) {
      const v = parsed.searchParams.get('v');
      if (v) return v;

      const segments = parsed.pathname.split('/').filter(Boolean);
      if (
        segments.length >= 2 &&
        ['shorts', 'embed', 'live', 'v'].includes(segments[0].toLowerCase())
      ) {
        return segments[1];
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function isInstagramUrl(urlStr: string): boolean {
  try {
    const host = new URL(urlStr).hostname.toLowerCase().replace(/^www\./, '');
    return host === 'instagram.com' || host === 'instagr.am' || host === 'm.instagram.com';
  } catch {
    return false;
  }
}

export function isFacebookUrl(urlStr: string): boolean {
  try {
    const host = new URL(urlStr).hostname.toLowerCase().replace(/^www\./, '');
    return (
      host === 'facebook.com' ||
      host === 'm.facebook.com' ||
      host === 'web.facebook.com' ||
      host === 'fb.watch' ||
      host === 'fb.com'
    );
  } catch {
    return false;
  }
}

export function isFacebookReelUrl(urlStr: string): boolean {
  if (!isFacebookUrl(urlStr)) return false;
  try {
    const parsed = new URL(urlStr);
    return /\/(reels?|share\/r)\//i.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function getInstagramPermalink(urlStr: string): string {
  try {
    const parsed = new URL(urlStr);
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length >= 2 && ['p', 'reel', 'reels', 'tv'].includes(segments[0])) {
      const kind = segments[0] === 'reels' ? 'reel' : segments[0];
      return `https://www.instagram.com/${kind}/${segments[1]}/`;
    }
    return `${parsed.origin}${parsed.pathname.endsWith('/') ? parsed.pathname : `${parsed.pathname}/`}`;
  } catch {
    return urlStr;
  }
}

export function getFacebookEmbedUrl(urlStr: string): string {
  return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(urlStr)}&show_text=false&t=0`;
}

export function detectItemType(urlStr: string): ItemType {
  if (!urlStr) return 'note';
  if (extractYouTubeVideoId(urlStr)) return 'youtube';
  if (isInstagramUrl(urlStr)) return 'instagram';
  if (isFacebookUrl(urlStr)) return 'facebook';
  return 'article';
}

export function parseQuickAddInput(rawInput: string, now = Date.now()): ParsedQuickInput {
  const trimmed = rawInput.trim();
  const extractedUrl = extractFirstUrl(trimmed);

  if (!extractedUrl) {
    const singleLine = trimmed.replace(/\s+/g, ' ').trim();
    const title = singleLine.length > 40 ? `${singleLine.slice(0, 40)}…` : singleLine || '未命名筆記';
    return {
      type: 'note',
      title,
      url: '',
      domain: '',
      content_md: trimmed,
      needsYoutubeOEmbed: false,
    };
  }

  const normalizedUrl = cleanUrl(extractedUrl);
  const domain = extractDomain(normalizedUrl);
  const type = detectItemType(normalizedUrl);
  const timeLabel = formatShortTimestamp(now);

  const accompanyingText = trimmed.replace(extractedUrl, '').trim();

  let title = `${domain || '文章'} · ${timeLabel}`;
  let contentMd = '';

  if (type === 'youtube') {
    title = accompanyingText
      ? accompanyingText.replace(/\s+/g, ' ').slice(0, 80)
      : `YouTube 影片 · ${timeLabel}`;
  } else if (type === 'instagram') {
    const isReel = /\/reels?\//i.test(normalizedUrl);
    title = accompanyingText
      ? accompanyingText.replace(/\s+/g, ' ').slice(0, 60)
      : `Instagram ${isReel ? 'Reels' : '貼文'} · ${timeLabel}`;
    if (accompanyingText) {
      contentMd = `> 分享文案：\n> ${accompanyingText.replace(/\n/g, '\n> ')}`;
    }
  } else if (type === 'facebook') {
    const isReel = isFacebookReelUrl(normalizedUrl);
    title = accompanyingText
      ? accompanyingText.replace(/\s+/g, ' ').slice(0, 60)
      : `Facebook ${isReel ? 'Reels' : '影片 / 貼文'} · ${timeLabel}`;
    if (accompanyingText) {
      contentMd = `> 分享文案：\n> ${accompanyingText.replace(/\n/g, '\n> ')}`;
    }
  } else {
    title = accompanyingText
      ? accompanyingText.replace(/\s+/g, ' ').slice(0, 80)
      : `${domain || '網頁文章'} · ${timeLabel}`;
  }

  return {
    type,
    title,
    url: normalizedUrl,
    domain,
    content_md: contentMd,
    needsYoutubeOEmbed: type === 'youtube',
  };
}

export async function fetchYouTubeOEmbedTitle(url: string): Promise<string | null> {
  try {
    const endpoint = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`;
    const response = await fetch(endpoint);
    if (!response.ok) return null;
    const data = (await response.json()) as { title?: string };
    return typeof data.title === 'string' && data.title.trim() ? data.title.trim() : null;
  } catch {
    return null;
  }
}
