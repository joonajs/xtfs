import { Check, Copy, Download, Trash2 } from 'lucide-react';
import { useState } from 'react';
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
}: {
  item: RoomItem;
  nowMs: number;
  downloadHref?: string;
  copyValue?: string;
  onCopy?: (val: string) => void;
  onDelete: (id: string) => void;
  hideDownload?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (!copyValue || !onCopy) return;
    onCopy(copyValue);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5 text-[11px] text-[var(--text-muted)]">
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="truncate font-medium text-[var(--text-muted)]">{item.from.device}</span>
        <span className="text-[var(--text-subtle)]">·</span>
        <span className="shrink-0 tabular-nums text-[var(--text-subtle)]">
          {formatRelativeTime(item.createdAt, nowMs)}
        </span>
      </div>

      <div className="card-actions flex shrink-0 items-center gap-1">
        {copyValue !== undefined && onCopy && (
          <button
            type="button"
            onClick={handleCopy}
            title="Copy"
            aria-label="Copy"
            className="flex h-11 w-11 sm:h-7 sm:w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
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
            title="Download"
            aria-label={`Download ${item.name}`}
            className="flex h-11 w-11 sm:h-7 sm:w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          >
            <Download className="h-3.5 w-3.5" />
          </a>
        )}

        <button
          type="button"
          onClick={() => onDelete(item.id)}
          title="Delete"
          aria-label={`Delete ${item.name}`}
          className="flex h-11 w-11 sm:h-7 sm:w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[#ff5a3c]/15 hover:text-[#ff5a3c] cursor-pointer"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
