import { AlertCircle, X } from 'lucide-react';
import { formatBytes, formatSpeed, middleEllipsis } from '../../lib/format';
import type { UploadTask } from '../../lib/types';
import { CardShell } from './CardShell';

export function UploadingCard({
  task,
  onDismiss,
}: {
  task: UploadTask;
  onDismiss: (tempId: string) => void;
}) {
  const pct = Math.round(task.progress * 100);
  const speed = formatSpeed(task.speedBps);

  return (
    <CardShell burn={task.burn}>
      <div className="flex items-center gap-3">
        {task.status === 'error' ? (
          <AlertCircle className="h-5 w-5 shrink-0 text-[#ff5a42]" />
        ) : (
          <span className="w-9 shrink-0 font-mono text-xs font-medium tabular-nums text-[var(--text)]">
            {pct}%
          </span>
        )}

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-[var(--text)]">
            {middleEllipsis(task.name, 28)}
          </p>
          {task.status === 'error' ? (
            <p className="mt-0.5 text-xs text-[#ff5a42]">{task.error}</p>
          ) : (
            <p className="mt-0.5 text-xs tabular-nums text-[var(--text-muted)]">
              {formatBytes(task.size)}
              {speed ? ` · ${speed}` : ''}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={task.status === 'error' ? () => onDismiss(task.tempId) : task.cancel}
          aria-label={task.status === 'error' ? 'Dismiss error' : 'Cancel upload'}
          className="flex h-11 w-11 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {task.status === 'uploading' && (
        <div className="mt-3 h-0.5 w-full overflow-hidden rounded-full bg-[var(--surface-3)]">
          <div
            className={`h-full transition-all duration-150 ${
              task.burn ? 'bg-[#ff3b1f]' : 'bg-[var(--text)]'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </CardShell>
  );
}
