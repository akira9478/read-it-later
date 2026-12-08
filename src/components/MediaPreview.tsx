import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Copy,
  Film,
  Globe,
  Instagram,
  RefreshCw,
  Youtube,
} from 'lucide-react';
import type { DigestItem } from '../types';
import { copyToClipboard } from '../utils/aiShortcuts';
import {
  extractYouTubeVideoId,
  fetchYouTubeOEmbedTitle,
  getFacebookEmbedUrl,
  getInstagramPermalink,
  isFacebookReelUrl,
} from '../utils/urlParser';

declare global {
  interface Window {
    instgrm?: {
      Embeds?: {
        process: () => void;
      };
    };
  }
}

const IG_EMBED_SCRIPT_URL = 'https://www.instagram.com/embed.js';

function loadInstagramEmbedScript(): Promise<void> {
  return new Promise((resolve) => {
    if (window.instgrm?.Embeds) {
      resolve();
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${IG_EMBED_SCRIPT_URL}"]`
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      setTimeout(resolve, 400);
      return;
    }

    const script = document.createElement('script');
    script.src = IG_EMBED_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => resolve();
    document.body.appendChild(script);
  });
}

interface MediaPreviewProps {
  item: DigestItem;
  onRefreshTitle: (newTitle: string) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'warning' | 'error') => void;
}

export function MediaPreview({ item, onRefreshTitle, onNotify }: MediaPreviewProps) {
  const igContainerRef = useRef<HTMLDivElement>(null);
  const [refreshingTitle, setRefreshingTitle] = useState(false);

  useEffect(() => {
    if (item.type !== 'instagram' || !item.url) return;
    let cancelled = false;

    void loadInstagramEmbedScript().then(() => {
      if (!cancelled) {
        window.instgrm?.Embeds?.process();
      }
    });

    return () => {
      cancelled = true;
    };
  }, [item.type, item.url]);

  if (item.type === 'note') {
    return null;
  }

  const handleCopyUrl = async () => {
    const ok = await copyToClipboard(item.url);
    onNotify(ok ? '已複製乾淨網址' : '複製失敗，請手動選取網址', ok ? 'success' : 'warning');
  };

  if (item.type === 'youtube') {
    const videoId = extractYouTubeVideoId(item.url);

    const handleRefreshYoutubeTitle = async () => {
      if (!item.url) return;
      setRefreshingTitle(true);
      const title = await fetchYouTubeOEmbedTitle(item.url);
      setRefreshingTitle(false);
      if (title) {
        onRefreshTitle(title);
        onNotify('已透過 YouTube oEmbed 更新片名', 'success');
      } else {
        onNotify('無法抓取 YouTube 片名，請確認影片是否公開', 'warning');
      }
    };

    return (
      <div className="flex flex-col gap-2.5">
        {videoId ? (
          <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-black">
            <iframe
              className="h-full w-full"
              src={`https://www.youtube-nocookie.com/embed/${videoId}`}
              title={item.title || 'YouTube 影片預覽'}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 text-center text-xs text-[var(--text-muted)]">
            <Youtube className="mb-2 h-7 w-7 text-[#e5484d]" aria-hidden="true" />
            無法解析 YouTube 影片 ID，請直接前往原網址觀看。
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Youtube className="h-3.5 w-3.5 shrink-0 text-[#e5484d]" aria-hidden="true" />
            <span className="truncate font-mono text-[11px] text-[var(--text-muted)]">
              {item.url}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={handleRefreshYoutubeTitle}
              disabled={refreshingTitle}
              aria-label="重新抓取 YouTube 片名"
              className="inline-flex h-7 items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-transparent px-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3 w-3 ${refreshingTitle ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              抓片名
            </button>
            <button
              type="button"
              onClick={handleCopyUrl}
              aria-label="複製影片網址"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-7 items-center gap-1 rounded-md bg-[var(--cta-bg)] px-2.5 text-xs font-medium text-[var(--cta-text)] transition-colors hover:bg-[var(--cta-bg-hover)]"
            >
              YouTube
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (item.type === 'instagram') {
    const permalink = getInstagramPermalink(item.url);

    return (
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
          <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
            <Instagram className="h-3.5 w-3.5 text-[#e1306c]" aria-hidden="true" />
            <span>Instagram 預覽</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyUrl}
              aria-label="複製 Instagram 網址"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-7 items-center gap-1 rounded-md bg-[var(--cta-bg)] px-2.5 text-xs font-medium text-[var(--cta-text)] transition-colors hover:bg-[var(--cta-bg-hover)]"
            >
              在 IG 原視窗開啟
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>

        <div
          ref={igContainerRef}
          className="instagram-embed-wrapper overscroll-contain max-h-[500px] overflow-y-auto rounded-xl border border-[var(--border-hairline)] bg-white p-2"
        >
          <blockquote
            key={permalink}
            className="instagram-media"
            data-instgrm-permalink={permalink}
            data-instgrm-version="14"
            style={{
              background: '#FFF',
              border: 0,
              borderRadius: '10px',
              margin: '0 auto',
              maxWidth: '540px',
              minWidth: '260px',
              width: '100%',
            }}
          >
            <div className="p-6 text-center text-xs text-neutral-500">
              <p className="mb-2">正在載入 Instagram 內容…</p>
              <a
                href={permalink}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-neutral-900 underline underline-offset-2"
              >
                若無法內嵌顯示，請點此前往 Instagram 檢視
              </a>
            </div>
          </blockquote>
        </div>
      </div>
    );
  }

  if (item.type === 'facebook') {
    const isReel = isFacebookReelUrl(item.url);
    const embedSrc = getFacebookEmbedUrl(item.url);

    return (
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
          <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
            <Film className="h-3.5 w-3.5 text-[#1877f2]" aria-hidden="true" />
            <span>Facebook {isReel ? 'Reels' : '影片'} 預覽</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyUrl}
              aria-label="複製 Facebook 網址"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-hairline)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-7 items-center gap-1 rounded-md bg-[var(--cta-bg)] px-2.5 text-xs font-medium text-[var(--cta-text)] transition-colors hover:bg-[var(--cta-bg-hover)]"
            >
              在 FB 原視窗開啟
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="flex justify-center overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-black">
          <iframe
            src={embedSrc}
            title={item.title || 'Facebook Reels 預覽'}
            className={
              isReel
                ? 'aspect-[9/16] h-[500px] max-h-[65vh] w-auto max-w-full border-0'
                : 'aspect-video w-full border-0'
            }
            scrolling="no"
            allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>
        <p className="text-[11px] text-[var(--text-muted)]">
          若該則 Reels 為限好友觀看或短網址無法內嵌播放，請點右上方「在 FB 原視窗開啟」。
        </p>
      </div>
    );
  }

  // Editorial Article Preview Card
  return (
    <div className="flex h-full flex-col justify-between gap-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
      <div className="space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-primary)]">
            <Globe className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              網頁文章
            </p>
            <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {item.domain || '外部連結'}
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 p-3">
          <p className="mb-1 text-[11px] font-medium text-[var(--text-muted)]">
            乾淨網址（已清除追蹤參數）
          </p>
          <p className="break-all font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {item.url}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleCopyUrl}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-transparent px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
        >
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          複製
        </button>
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--cta-bg)] px-4 text-xs font-medium text-[var(--cta-text)] transition-colors hover:bg-[var(--cta-bg-hover)]"
        >
          閱讀原文
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
