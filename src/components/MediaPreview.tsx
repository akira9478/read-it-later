import { useEffect, useRef, useState } from 'react';
import { Copy, ExternalLink, Globe, Instagram, RefreshCw, Youtube } from 'lucide-react';
import type { DigestItem } from '../types';
import { copyToClipboard } from '../utils/aiShortcuts';
import {
  extractYouTubeVideoId,
  fetchYouTubeOEmbedTitle,
  getInstagramPermalink,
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
      // In case already loaded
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
      <div className="flex flex-col gap-3">
        {videoId ? (
          <div className="relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-950 shadow-sm aspect-video">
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
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
            <Youtube className="mb-2 h-8 w-8 text-rose-500" />
            無法解析 YouTube 影片 ID，請直接前往原網址觀看。
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <div className="flex items-center gap-2 min-w-0">
            <Youtube className="h-4 w-4 shrink-0 text-rose-600" />
            <span className="truncate font-mono text-[11px] text-slate-500">{item.url}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleRefreshYoutubeTitle}
              disabled={refreshingTitle}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              title="重新從 YouTube oEmbed 補抓片名"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshingTitle ? 'animate-spin' : ''}`} />
              抓片名
            </button>
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <Copy className="h-3.5 w-3.5" />
              複製
            </button>
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700"
            >
              YouTube 開啟
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (item.type === 'instagram') {
    const permalink = getInstagramPermalink(item.url);

    return (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-pink-200/70 bg-gradient-to-r from-pink-50 via-rose-50 to-amber-50 px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-pink-900">
            <Instagram className="h-4 w-4 text-pink-600" />
            <span>Instagram 嵌入預覽</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center gap-1 rounded-md border border-pink-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-pink-50"
            >
              <Copy className="h-3.5 w-3.5" />
              複製
            </button>
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md bg-gradient-to-r from-pink-600 to-orange-500 px-3 py-1 text-xs font-semibold text-white shadow-sm hover:opacity-95"
            >
              在 IG 原視窗開啟
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        <div
          ref={igContainerRef}
          className="instagram-embed-wrapper max-h-[520px] overflow-y-auto rounded-xl border border-slate-200 bg-white p-2"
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
              minWidth: '280px',
              width: '100%',
            }}
          >
            <div className="p-6 text-center text-xs text-slate-500">
              <p className="mb-2">正在載入 Instagram 內容…</p>
              <a
                href={permalink}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-pink-600 underline"
              >
                若無法載入，請點此前往 Instagram 檢視
              </a>
            </div>
          </blockquote>
        </div>
      </div>
    );
  }

  // Article preview card
  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white p-5 shadow-xs">
      <div className="space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-2xs">
            <Globe className="h-5 w-5 text-indigo-600" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              網頁文章
            </p>
            <p className="truncate text-sm font-semibold text-slate-800">
              {item.domain || '外部連結'}
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200/80 bg-white p-3">
          <p className="mb-1 text-[11px] font-medium text-slate-400">乾淨網址（已移除追蹤參數）</p>
          <p className="break-all font-mono text-xs leading-relaxed text-slate-600">{item.url}</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-slate-800"
        >
          在新分頁閱讀原文
          <ExternalLink className="h-4 w-4" />
        </a>
        <button
          type="button"
          onClick={handleCopyUrl}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
        >
          <Copy className="h-4 w-4" />
          複製網址
        </button>
      </div>
    </div>
  );
}
