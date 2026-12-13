import { AlertCircle, X } from 'lucide-react';
import { formatBytes, formatSpeed, middleEllipsis } from '../../lib/format';
import type { UploadTask } from '../../lib/types';

export function UploadingCard({
  task,
  onDismiss,
}: {
  task: UploadTask;
  onDismiss: (tempId: string) => void;
}) {
  const r = 16;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - task.progress);
  const pct = Math.round(task.progress * 100);
  const speed = formatSpeed(task.speedBps);

  return (
    <div className="rounded-[18px] card-surface p-4">
      <div className="flex items-center gap-3.5">
        {task.status === 'error' ? (
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[#ff5a3c]/35 bg-[#ff5a3c]/12 text-[#ff5a3c]">
            <AlertCircle className="h-5 w-5" />
          </div>
        ) : (
          <div className="relative flex h-11 w-11 shrink-0 items-center justify-center">
            <svg className="h-11 w-11 -rotate-90" viewBox="0 0 40 40" aria-hidden="true">
              <circle
                cx="20"
                cy="20"
                r={r}
                fill="none"
                stroke="var(--border-strong)"
                strokeWidth="3"
              />
              <circle
                cx="20"
                cy="20"
                r={r}
                fill="none"
                stroke={task.burn ? 'var(--burn)' : 'var(--accent-1)'}
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={c}
                strokeDashoffset={offset}
              />
            </svg>
            <span className="absolute text-[10px] font-semibold tabular-nums text-[var(--text)]">
              {pct}%
            </span>
          </div>
        )}

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-[var(--text)]">
            {middleEllipsis(task.name, 30)}
          </p>
          {task.status === 'error' ? (
            <p className="mt-0.5 text-xs font-medium text-[#ff7359]">{task.error}</p>
          ) : (
            <p className="mt-0.5 text-xs tabular-nums text-[var(--text-muted)]">
              {formatBytes(task.size)}
              {speed ? ` · ${speed}` : ' · Uploading…'}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={task.status === 'error' ? () => onDismiss(task.tempId) : task.cancel}
          aria-label={task.status === 'error' ? 'Dismiss error' : 'Cancel upload'}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] transition hover:text-[var(--text)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
