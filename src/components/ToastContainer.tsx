import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-20 left-4 right-4 z-50 flex flex-col items-center gap-2 sm:bottom-6 sm:left-6 sm:right-auto sm:items-start">
      {toasts.map((toast) => {
        const tone = toast.tone ?? 'info';
        const toneStyles =
          tone === 'success'
            ? 'border-emerald-200 bg-emerald-950 text-emerald-50'
            : tone === 'warning'
              ? 'border-amber-200 bg-amber-950 text-amber-50'
              : tone === 'error'
                ? 'border-rose-200 bg-rose-950 text-rose-50'
                : 'border-slate-700 bg-slate-900 text-slate-50';

        const Icon =
          tone === 'success'
            ? CheckCircle2
            : tone === 'warning' || tone === 'error'
              ? AlertCircle
              : Info;

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex max-w-md items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm shadow-lg ${toneStyles}`}
          >
            <Icon className="h-4 w-4 shrink-0 opacity-90" />
            <span className="leading-snug">{toast.text}</span>
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  onDismiss(toast.id);
                }}
                className="ml-1 shrink-0 rounded-md bg-white/15 px-2 py-0.5 text-xs font-semibold text-white hover:bg-white/25"
              >
                {toast.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="ml-0.5 shrink-0 rounded p-0.5 opacity-70 hover:bg-white/10 hover:opacity-100"
              aria-label="關閉提示"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
