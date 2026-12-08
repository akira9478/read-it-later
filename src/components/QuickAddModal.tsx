import { useEffect, useMemo, useRef, useState } from 'react';
import { Globe, Instagram, Link2, StickyNote, X, Youtube } from 'lucide-react';
import { parseQuickAddInput } from '../utils/urlParser';

interface QuickAddModalProps {
  open: boolean;
  initialText?: string;
  onClose: () => void;
  onSubmit: (rawText: string) => void;
}

export function QuickAddModal({ open, initialText = '', onClose, onSubmit }: QuickAddModalProps) {
  const [text, setText] = useState(initialText);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      setText(initialText);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 30);
    }
  }, [open, initialText]);

  const preview = useMemo(() => {
    if (!text.trim()) return null;
    return parseQuickAddInput(text);
  }, [text]);

  if (!open) return null;

  const handleSubmit = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    onSubmit(trimmed);
    setText('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-semibold text-slate-900">快速入庫（網址或靈感筆記）</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="關閉"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-5">
          <textarea
            ref={inputRef}
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onClose();
              } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey || !text.includes('\n'))) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder="貼上 YouTube / Instagram / 文章連結（含 IG 分享文案也 OK），或直接輸入純文字筆記…"
            className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />

          {preview && (
            <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs">
              {preview.type === 'youtube' && (
                <Youtube className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              )}
              {preview.type === 'instagram' && (
                <Instagram className="mt-0.5 h-4 w-4 shrink-0 text-pink-600" />
              )}
              {preview.type === 'article' && (
                <Globe className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
              )}
              {preview.type === 'note' && (
                <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              )}
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="font-medium text-slate-800">
                  偵測類型：
                  {preview.type === 'youtube'
                    ? 'YouTube 影片（入庫後背景自動補抓片名）'
                    : preview.type === 'instagram'
                      ? 'Instagram 貼文 / Reels'
                      : preview.type === 'article'
                        ? `網頁文章（${preview.domain}）`
                        : '純文字筆記'}
                </p>
                {preview.url && (
                  <p className="truncate font-mono text-[11px] text-slate-500">
                    乾淨網址：{preview.url}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between pt-1">
            <p className="text-[11px] text-slate-400">
              提示：桌機版任意處直接按 <kbd className="rounded border border-slate-200 bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-600">Ctrl/Cmd + V</kbd> 也可直接入庫
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={!text.trim()}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                立即入庫
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
