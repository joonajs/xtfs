import { Check, Copy, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatRelativeTime } from '../../lib/format';
import type { RevealedBurnItem } from '../../lib/types';
import { BurnBadge } from '../BurnBadge';
import { CardShell } from './CardShell';

export function RevealedBurnCard({
  note,
  nowMs,
  compact = false,
  onCopy,
  onDismiss,
}: {
  note: RevealedBurnItem;
  nowMs: number;
  compact?: boolean;
  onCopy: (text: string, label?: string) => void;
  onDismiss: (id: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = () => {
    onCopy(note.text, 'Copied one-time note');
    setCopied(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <CardShell burn className={compact ? 'p-3' : 'p-4'}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <BurnBadge label="Revealed · Deleted from server" />
        <button
          type="button"
          onClick={() => onDismiss(note.id)}
          aria-label="Dismiss revealed note"
          title="Dismiss"
          className="flex h-6 w-6 items-center justify-center rounded-[3px] text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="code-scroll max-h-60 overflow-y-auto rounded-[3px] border border-[var(--border)] bg-[var(--surface-2)] p-3">
        <p className="select-all whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-[var(--text)]">
          {note.text}
        </p>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5 text-xs text-[var(--text-subtle)]">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate">{note.from.device}</span>
          <span aria-hidden="true">·</span>
          <span className="shrink-0 font-mono text-[11px] tabular-nums">
            {formatRelativeTime(note.createdAt, nowMs)}
          </span>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex h-7 items-center gap-1.5 rounded-[3px] btn-accent px-2.5 text-xs font-medium transition active:scale-[0.98] cursor-pointer"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
    </CardShell>
  );
}
