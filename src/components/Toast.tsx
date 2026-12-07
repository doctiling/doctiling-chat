import * as React from 'react';
import { X } from 'lucide-react';
import { useLanguage } from '../i18n/use-language';

export type ToastItem = {
  id: number;
  /** A short heading above the message (an alert's title); the message then reads as its body. */
  title?: string;
  message: string;
  kind?: 'info' | 'error';
  action?: { label: string; hint?: string; onClick: () => void };
  /** ms; 0 = sticky */
  duration?: number;
};

type Ctx = {
  toasts: ToastItem[];
  push: (toast: Omit<ToastItem, 'id'>) => number;
  dismiss: (id: number) => void;
};

const ToastContext = React.createContext<Ctx | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const seq = React.useRef(0);
  const dismiss = React.useCallback((id: number) => setToasts((ts) => ts.filter((t) => t.id !== id)), []);
  const push = React.useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = ++seq.current;
      setToasts((ts) => [...ts.filter((t) => t.message !== toast.message), { ...toast, id }]);
      const duration = toast.duration ?? 5000;
      if (duration > 0) window.setTimeout(() => dismiss(id), duration);
      return id;
    },
    [dismiss],
  );
  const value = React.useMemo(() => ({ toasts, push, dismiss }), [toasts, push, dismiss]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastViewport />
    </ToastContext.Provider>
  );
}

export function useToast(): Ctx {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error('useToast outside <ToastProvider>');
  return ctx;
}

function ToastViewport() {
  const { toasts, dismiss } = useToast();
  const { t: tr } = useLanguage();
  if (toasts.length === 0) return null;
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-2 z-[60] flex flex-col items-center gap-2 px-3"
      role="region"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role={t.kind === 'error' ? 'alert' : 'status'}
          className={`pointer-events-auto w-full max-w-md rounded-xl border px-3 py-2 text-sm shadow-lg ${
            t.kind === 'error'
              ? 'border-destructive/40 bg-card text-destructive'
              : 'border-border bg-card text-card-foreground'
          }`}
          data-testid="toast"
        >
          {/* Owner report 2026-12-06 (phone): the action sat beside the text and took half the toast. The text gets the
              full width; the action is a compact pill under it, and a small close sits in the corner. */}
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1 py-0.5">
              {t.title && <p className="line-clamp-1 font-semibold">{t.title}</p>}
              <p className={t.title ? 'line-clamp-3 text-muted-foreground' : 'line-clamp-4'}>{t.message}</p>
            </div>
            {t.action && (
              <button
                type="button"
                aria-label={tr('app.close')}
                className="-mr-1 -mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
                onClick={() => dismiss(t.id)}
                data-testid="toast-close"
              >
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            )}
          </div>
          {t.action && (
            <div className="mt-1.5 flex justify-end">
              <button
                type="button"
                className="inline-flex h-8 max-w-full items-center truncate rounded-full bg-primary/10 px-3 text-xs font-medium text-primary hover:bg-primary/15"
                onClick={() => {
                  t.action?.onClick();
                  dismiss(t.id);
                }}
                data-testid="toast-action"
              >
                <span className="truncate">{t.action.label}</span>
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
