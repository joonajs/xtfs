import { AlertCircle, X } from 'lucide-react';
import { formatBytes, formatSpeed, middleEllipsis } from '../../lib/format';
import type { UploadTask } from '../../lib/types';
import { CardShell } from './CardShell';

function asciiMeter(progress: number, width = 10): string {
  const filled = Math.round(Math.max(0, Math.min(1, progress)) * width);
  return `[${'█'.repeat(filled)}${'░'.repeat(width - filled)}]`;
}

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
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#ff3b1f]/40 bg-[#ff3b1f]/12 text-[#ff3b1f]">
            <AlertCircle className="h-4 w-4" />
          </div>
        ) : (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] font-mono text-[11px] font-semibold tabular-nums text-[var(--text)]">
            {pct}%
          </div>
        )}

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-[var(--text)]">
            {middleEllipsis(task.name, 28)}
          </p>
          {task.status === 'error' ? (
            <p className="mt-0.5 font-mono text-[11px] font-medium text-[#ff5a42]">
              {task.error}
            </p>
          ) : (
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {asciiMeter(task.progress)} {formatBytes(task.size)}
              {speed ? ` · ${speed}` : ''}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={task.status === 'error' ? () => onDismiss(task.tempId) : task.cancel}
          aria-label={task.status === 'error' ? 'Dismiss error' : 'Cancel upload'}
          className="flex h-11 w-11 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] transition hover:text-[var(--text)] cursor-pointer"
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
