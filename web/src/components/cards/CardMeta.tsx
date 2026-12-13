import { Check, Copy, Download, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatRelativeTime } from '../../lib/format';
import type { RoomItem } from '../../lib/types';

export function CardMeta({
  item,
  nowMs,
  downloadHref,
  copyValue,
  onCopy,
  onDelete,
  hideDownload = false,
  readOnly = false,
  compact = false,
  isSelf = false,
}: {
  item: RoomItem;
  nowMs: number;
  downloadHref?: string;
  copyValue?: string;
  onCopy?: (val: string) => void;
  onDelete: (id: string) => void;
  hideDownload?: boolean;
  readOnly?: boolean;
  compact?: boolean;
  isSelf?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = () => {
    if (!copyValue || !onCopy) return;
    onCopy(copyValue);
    setCopied(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      className={`${
        compact ? 'mt-2.5 pt-2' : 'mt-3 pt-2.5'
      } flex items-center justify-between gap-2 border-t border-[var(--border)] text-xs text-[var(--text-subtle)]`}
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <span className={`truncate ${isSelf ? 'text-[var(--text-muted)]' : ''}`}>
          {item.from.device}
        </span>
        {isSelf && (
          <span className="shrink-0 rounded-[2px] border border-[var(--border)] bg-[var(--surface-2)] px-1 py-px font-mono text-[9px] uppercase tracking-wider text-[var(--text-subtle)]">
            you
          </span>
        )}
        <span aria-hidden="true">·</span>
        <span className="shrink-0 font-mono text-[11px] tabular-nums">
          {formatRelativeTime(item.createdAt, nowMs)}
        </span>
        {item.kind === 'file' && !item.burn && item.downloads > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span
              title={`Downloaded ${item.downloads} ${item.downloads === 1 ? 'time' : 'times'}`}
              className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]"
            >
              <Download className="h-2.5 w-2.5" />
              <span>{item.downloads}</span>
            </span>
          </>
        )}
      </div>

      <div className="card-actions flex shrink-0 items-center gap-0.5">
        {copyValue !== undefined && onCopy && (
          <button
            type="button"
            onClick={handleCopy}
            title="Copy"
            aria-label="Copy"
            className="flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-[3px] text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[var(--live)]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        )}

        {!hideDownload && downloadHref && (
          <a
            href={downloadHref}
            download={item.name}
            draggable={false}
            title="Download"
            aria-label={`Download ${item.name}`}
            className="flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-[3px] text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          >
            <Download className="h-3.5 w-3.5" />
          </a>
        )}

        {!readOnly && (
          <button
            type="button"
            onClick={() => onDelete(item.id)}
            title="Delete"
            aria-label={`Delete ${item.name}`}
            className="flex h-8 w-8 sm:h-7 sm:w-7 items-center justify-center rounded-[3px] text-[var(--text-muted)] transition hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
