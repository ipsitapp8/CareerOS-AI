'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, HelpCircle, PenLine } from 'lucide-react';
import Button from './Button';
import { useIsClient } from '@/hooks/useIsClient';
import styles from './Dialog.module.css';

export interface ConfirmOptions {
  title: string;
  body?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Styles the dialog for an irreversible action and makes the confirm button red. */
  destructive?: boolean;
}

export interface PromptOptions {
  title: string;
  body?: string;
  label: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  maxLength?: number;
  /** Return an error message to block submission, or null to accept. */
  validate?: (value: string) => string | null;
}

interface DialogContextValue {
  /** Resolves true when confirmed, false when cancelled or dismissed. */
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  /** Resolves the entered string, or null when cancelled or dismissed. */
  prompt: (options: PromptOptions) => Promise<string | null>;
}

const DialogContext = createContext<DialogContextValue | null>(null);

type PendingDialog =
  | { kind: 'confirm'; options: ConfirmOptions; resolve: (value: boolean) => void }
  | { kind: 'prompt'; options: PromptOptions; resolve: (value: string | null) => void };

/**
 * Promise-based replacements for `window.confirm` and `window.prompt`.
 *
 * The native versions block the main thread, cannot be styled or themed, are inconsistent
 * across browsers, and are increasingly suppressed entirely in cross-origin frames. Keeping
 * the promise shape means call sites read almost identically to what they replaced:
 *
 *   if (!(await confirm({ title: 'Delete this?' }))) return;
 */
export function DialogProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<PendingDialog | null>(null);
  const mounted = useIsClient();

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => setPending({ kind: 'confirm', options, resolve })),
    []
  );

  const prompt = useCallback(
    (options: PromptOptions) =>
      new Promise<string | null>((resolve) => setPending({ kind: 'prompt', options, resolve })),
    []
  );

  const settle = useCallback(
    (value: boolean | string | null) => {
      if (!pending) return;
      if (pending.kind === 'confirm') pending.resolve(Boolean(value));
      else pending.resolve(typeof value === 'string' ? value : null);
      setPending(null);
    },
    [pending]
  );

  const value = useMemo(() => ({ confirm, prompt }), [confirm, prompt]);

  return (
    <DialogContext.Provider value={value}>
      {children}
      {mounted &&
        pending &&
        createPortal(
          <DialogSurface
            // Remounts per dialog so the prompt input re-seeds from its own defaultValue.
            key={`${pending.kind}-${pending.options.title}`}
            pending={pending}
            onSettle={settle}
          />,
          document.body
        )}
    </DialogContext.Provider>
  );
}

function DialogSurface({
  pending,
  onSettle,
}: {
  pending: PendingDialog;
  onSettle: (value: boolean | string | null) => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const bodyId = useId();

  const isPrompt = pending.kind === 'prompt';
  const [value, setValue] = useState(isPrompt ? (pending.options.defaultValue ?? '') : '');
  const [error, setError] = useState<string | null>(null);

  const cancel = useCallback(() => onSettle(isPrompt ? null : false), [isPrompt, onSettle]);

  const accept = useCallback(() => {
    if (!isPrompt) {
      onSettle(true);
      return;
    }

    const trimmed = value.trim();
    const validate = pending.options.validate ?? ((v: string) => (v ? null : 'This field is required'));
    const message = validate(trimmed);
    if (message) {
      setError(message);
      inputRef.current?.focus();
      return;
    }
    onSettle(trimmed);
  }, [isPrompt, onSettle, pending, value]);

  // Focus the primary control on open, and restore focus to wherever the user was when it closes.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;

    if (inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    } else {
      dialogRef.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }

    return () => previous?.focus?.();
  }, []);

  // Prevent the page behind from scrolling while a modal is open.
  useEffect(() => {
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = original;
    };
  }, []);

  // ESC closes; Tab is trapped inside the dialog so focus can't wander behind the backdrop.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        cancel();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [href], select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      if (!focusable || focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [cancel]);

  const destructive = pending.kind === 'confirm' && pending.options.destructive;
  const Icon = isPrompt ? PenLine : destructive ? AlertTriangle : HelpCircle;

  return (
    <div
      className={styles.backdrop}
      // Only a click that both starts and ends on the backdrop dismisses; a drag that
      // began inside the dialog must not close it.
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) cancel();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={pending.options.body ? bodyId : undefined}
        className={`${styles.dialog} ${destructive ? styles.danger : ''}`}
      >
        <div className={styles.header}>
          <span className={styles.iconWrap} aria-hidden="true">
            <Icon size={17} />
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 id={titleId} className={styles.title}>
              {pending.options.title}
            </h2>
            {pending.options.body && (
              <p id={bodyId} className={styles.body}>
                {pending.options.body}
              </p>
            )}
          </div>
        </div>

        {isPrompt && (
          <div className={styles.field}>
            <label className={styles.body} htmlFor={`${titleId}-input`}>
              {pending.options.label}
            </label>
            <input
              id={`${titleId}-input`}
              ref={inputRef}
              className={styles.input}
              value={value}
              maxLength={pending.options.maxLength ?? 255}
              placeholder={pending.options.placeholder}
              aria-invalid={error ? true : undefined}
              aria-errormessage={error ? `${titleId}-error` : undefined}
              onChange={(event) => {
                setValue(event.target.value);
                if (error) setError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  accept();
                }
              }}
              style={{ marginTop: 6 }}
            />
            {error && (
              <p id={`${titleId}-error`} className={styles.fieldError} role="alert">
                {error}
              </p>
            )}
          </div>
        )}

        <div className={styles.actions}>
          <Button variant="secondary" onClick={cancel}>
            {(pending.kind === 'confirm' && pending.options.cancelLabel) || 'Cancel'}
          </Button>
          <Button
            variant={destructive ? 'danger' : 'primary'}
            onClick={accept}
            data-autofocus={!isPrompt ? '' : undefined}
          >
            {pending.options.confirmLabel ?? (isPrompt ? 'Save' : 'Confirm')}
          </Button>
        </div>
      </div>
    </div>
  );
}

export function useDialog() {
  const context = useContext(DialogContext);
  if (!context) {
    throw new Error('useDialog must be used within a DialogProvider');
  }
  return context;
}
