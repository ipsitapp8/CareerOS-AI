'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useIsClient } from '@/hooks/useIsClient';
import styles from './Toast.module.css';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  /** Milliseconds before auto-dismiss. Pass 0 to require a manual dismiss. */
  durationMs?: number;
  action?: ToastAction;
  /** Fired when the toast leaves without its action being used. */
  onExpire?: () => void;
}

interface Toast extends Required<Pick<ToastOptions, 'title' | 'variant' | 'durationMs'>> {
  id: string;
  description?: string;
  action?: ToastAction;
  onExpire?: () => void;
}

interface ToastContextValue {
  toast: (options: ToastOptions) => string;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const DEFAULT_DURATION = 5000;
const ICONS: Record<ToastVariant, typeof CheckCircle2> = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
};

/**
 * Application-wide toast notifications.
 *
 * Replaces `window.alert`, which blocks the main thread, cannot be styled, is unusable on
 * mobile, and gives the user nowhere to undo from. Toasts are announced to assistive tech
 * via a polite live region, and hovering one pauses its timer so an Undo can't expire while
 * the user is reaching for it.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  // Portals need a DOM target, which only exists once hydrated.
  const mounted = useIsClient();

  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  // Tracks whether a toast's action ran, so `onExpire` doesn't also fire after an Undo.
  const consumed = useRef(new Set<string>());

  const remove = useCallback((id: string, runExpire: boolean) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);

    setToasts((current) => {
      const target = current.find((t) => t.id === id);
      if (target && runExpire && !consumed.current.has(id)) target.onExpire?.();
      consumed.current.delete(id);
      return current.filter((t) => t.id !== id);
    });
  }, []);

  const dismiss = useCallback((id: string) => remove(id, true), [remove]);

  const toast = useCallback(
    (options: ToastOptions) => {
      const id = crypto.randomUUID();
      const entry: Toast = {
        id,
        title: options.title,
        description: options.description,
        variant: options.variant ?? 'info',
        durationMs: options.durationMs ?? DEFAULT_DURATION,
        action: options.action,
        onExpire: options.onExpire,
      };

      setToasts((current) => [...current, entry]);

      if (entry.durationMs > 0) {
        timers.current.set(id, setTimeout(() => remove(id, true), entry.durationMs));
      }

      return id;
    },
    [remove]
  );

  // Any toast still pending when the page goes away must still settle — a deferred delete
  // waiting on `onExpire` would otherwise be dropped silently.
  useEffect(() => {
    const flush = () => {
      timers.current.forEach((timer) => clearTimeout(timer));
      timers.current.clear();
      setToasts((current) => {
        current.forEach((t) => {
          if (!consumed.current.has(t.id)) t.onExpire?.();
        });
        return [];
      });
    };

    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  const runAction = useCallback(
    (entry: Toast) => {
      consumed.current.add(entry.id);
      entry.action?.onClick();
      remove(entry.id, false);
    },
    [remove]
  );

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {mounted &&
        createPortal(
          <div className={styles.viewport} role="region" aria-label="Notifications">
            {toasts.map((entry) => {
              const Icon = ICONS[entry.variant];
              return (
                <div
                  key={entry.id}
                  className={`${styles.toast} ${styles[entry.variant]} ${styles.relative}`}
                  // Errors interrupt; successes and info wait their turn.
                  role={entry.variant === 'error' ? 'alert' : 'status'}
                  aria-live={entry.variant === 'error' ? 'assertive' : 'polite'}
                >
                  <Icon size={16} className={styles.icon} aria-hidden="true" />

                  <div className={styles.content}>
                    <p className={styles.title}>{entry.title}</p>
                    {entry.description && <p className={styles.description}>{entry.description}</p>}
                  </div>

                  {entry.action && (
                    <button type="button" className={styles.action} onClick={() => runAction(entry)}>
                      {entry.action.label}
                    </button>
                  )}

                  <button
                    type="button"
                    className={styles.dismiss}
                    onClick={() => dismiss(entry.id)}
                    aria-label="Dismiss notification"
                  >
                    <X size={14} />
                  </button>

                  {entry.durationMs > 0 && (
                    <span
                      className={styles.progress}
                      style={{ animationDuration: `${entry.durationMs}ms` }}
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })}
          </div>,
          document.body
        )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}
