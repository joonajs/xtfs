import { Check, ChevronRight, Download, Folder, Minus, Trash2 } from 'lucide-react';
import { formatBytes, formatRelativeTime } from '../../lib/format';
import type { RoomItem } from '../../lib/types';
import { CardShell } from './CardShell';

export interface FolderGroup {
  name: string;
  items: RoomItem[];
  totalSize: number;
  latestCreatedAt: number;
  deviceLabel: string;
  downloadableCount: number;
}

export function FolderRow({
  folder,
  nowMs,
  readOnly = false,
  selectState,
  selectionActive = false,
  downloading = false,
  onOpen,
  onToggleSelect,
  onDownloadFolder,
  onDeleteFolder,
}: {
  folder: FolderGroup;
  nowMs: number;
  readOnly?: boolean;
  selectState: 'none' | 'partial' | 'all';
  selectionActive?: boolean;
  downloading?: boolean;
  onOpen: () => void;
  onToggleSelect: (shiftKey: boolean) => void;
  onDownloadFolder: () => void;
  onDeleteFolder: () => void;
}) {
  const checked = selectState === 'all';
  const partial = selectState === 'partial';

  return (
    <div
      data-shatter
      className={`group flex items-center gap-3 px-3.5 py-2.5 transition-colors ${
        checked || partial
          ? 'bg-[var(--accent-soft)]/50 hover:bg-[var(--accent-soft)]/65'
          : 'hover:bg-[var(--surface-2)]/70'
      }`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={partial ? 'mixed' : checked}
        aria-label={`Select folder ${folder.name}`}
        onClick={(e) => {
          e.stopPropagation();
          onToggleSelect(e.shiftKey);
        }}
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border transition cursor-pointer ${
          checked || partial
            ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
            : selectionActive
              ? 'border-[var(--border-strong)] bg-[var(--surface-1)] hover:border-[var(--text-muted)]'
              : 'border-[var(--border)] bg-transparent opacity-50 group-hover:opacity-100 hover:border-[var(--border-strong)]'
        }`}
      >
        {checked && <Check className="h-3 w-3 stroke-[2.5]" />}
        {partial && <Minus className="h-3 w-3 stroke-[2.5]" />}
      </button>

      <button
        type="button"
        onClick={onOpen}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent)] transition group-hover:border-[var(--accent-border)] cursor-pointer"
        aria-label={`Open folder ${folder.name}`}
      >
        <Folder className="h-4 w-4" />
      </button>

      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpen}
          className="flex min-w-0 max-w-full items-center gap-2 text-left cursor-pointer"
        >
          <span className="truncate text-[13px] font-medium text-[var(--text)] transition group-hover:text-[var(--accent-text)]">
            {folder.name}
          </span>
          <span className="shrink-0 rounded-[2px] border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-px font-mono text-[10px] tabular-nums text-[var(--text-subtle)]">
            {folder.items.length} {folder.items.length === 1 ? 'file' : 'files'}
          </span>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-subtle)] opacity-60 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
        </button>

        <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] tabular-nums text-[var(--text-subtle)] sm:hidden">
          <span>{formatBytes(folder.totalSize)}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate font-sans">{folder.deviceLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="shrink-0">{formatRelativeTime(folder.latestCreatedAt, nowMs)}</span>
        </div>
      </div>

      <div className="hidden w-32 shrink-0 truncate text-xs text-[var(--text-muted)] md:block">
        {folder.deviceLabel}
      </div>

      <div className="hidden w-20 shrink-0 text-right font-mono text-[11px] tabular-nums text-[var(--text-muted)] sm:block">
        {formatBytes(folder.totalSize)}
      </div>

      <div className="hidden w-16 shrink-0 text-right font-mono text-[11px] tabular-nums text-[var(--text-subtle)] xl:block">
        {formatRelativeTime(folder.latestCreatedAt, nowMs)}
      </div>

      <div className="flex shrink-0 items-center justify-end gap-1 sm:w-[116px]">
        {folder.downloadableCount > 0 && (
          <button
            type="button"
            disabled={downloading}
            onClick={(e) => {
              e.stopPropagation();
              onDownloadFolder();
            }}
            title={`Download ${folder.name}.zip`}
            aria-label={`Download folder ${folder.name}`}
            className="flex h-7 w-7 items-center justify-center rounded-[3px] text-[var(--text-muted)] transition hover:bg-[var(--surface-3)] hover:text-[var(--text)] cursor-pointer disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        )}

        {!readOnly && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteFolder();
            }}
            title={`Delete folder ${folder.name} (${folder.items.length} files)`}
            aria-label={`Delete folder ${folder.name}`}
            className="flex h-7 w-7 items-center justify-center rounded-[3px] text-[var(--text-muted)] transition hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

export function FolderCard({
  folder,
  nowMs,
  readOnly = false,
  selectState,
  selectionActive = false,
  downloading = false,
  onOpen,
  onToggleSelect,
  onDownloadFolder,
  onDeleteFolder,
}: {
  folder: FolderGroup;
  nowMs: number;
  readOnly?: boolean;
  selectState: 'none' | 'partial' | 'all';
  selectionActive?: boolean;
  downloading?: boolean;
  onOpen: () => void;
  onToggleSelect: (shiftKey: boolean) => void;
  onDownloadFolder: () => void;
  onDeleteFolder: () => void;
}) {
  const checked = selectState === 'all';
  const partial = selectState === 'partial';

  return (
    <CardShell
      className={`p-4 ${
        checked || partial ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/40' : ''
      }`}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          role="checkbox"
          aria-checked={partial ? 'mixed' : checked}
          aria-label={`Select folder ${folder.name}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect(e.shiftKey);
          }}
          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border transition cursor-pointer ${
            checked || partial
              ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
              : selectionActive
                ? 'border-[var(--border-strong)] bg-[var(--surface-1)]'
                : 'border-[var(--border)] opacity-50 group-hover:opacity-100 hover:border-[var(--border-strong)]'
          }`}
        >
          {checked && <Check className="h-3 w-3 stroke-[2.5]" />}
          {partial && <Minus className="h-3 w-3 stroke-[2.5]" />}
        </button>

        <button
          type="button"
          onClick={onOpen}
          className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[3px] border border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent)]">
            <Folder className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-[var(--text)] transition group-hover:text-[var(--accent-text)]">
              {folder.name}
            </p>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {folder.items.length} {folder.items.length === 1 ? 'file' : 'files'} ·{' '}
              {formatBytes(folder.totalSize)}
            </p>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-subtle)]" />
        </button>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5 text-xs text-[var(--text-subtle)]">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate">{folder.deviceLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="shrink-0 font-mono text-[11px] tabular-nums">
            {formatRelativeTime(folder.latestCreatedAt, nowMs)}
          </span>
        </div>

        <div className="card-actions flex shrink-0 items-center gap-0.5">
          {folder.downloadableCount > 0 && (
            <button
              type="button"
              disabled={downloading}
              onClick={onDownloadFolder}
              title={`Download ${folder.name}.zip`}
              aria-label={`Download folder ${folder.name}`}
              className="flex h-7 w-7 items-center justify-center rounded-[3px] text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
          )}
          {!readOnly && (
            <button
              type="button"
              onClick={onDeleteFolder}
              title={`Delete folder ${folder.name}`}
              aria-label={`Delete folder ${folder.name}`}
              className="flex h-7 w-7 items-center justify-center rounded-[3px] text-[var(--text-muted)] transition hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </CardShell>
  );
}
