import { Check, Copy, Download, Eye, Film, Flame, ImageOff, Music, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatBytes, formatRelativeTime, getExtensionLabel } from '../../lib/format';
import type { RoomItem } from '../../lib/types';
import { FilePreviewModal, getFilePreviewKind } from './FilePreviewModal';

export function FileRow({
  item,
  displayName,
  folderPath,
  nowMs,
  isImage,
  isMedia,
  readOnly = false,
  selected = false,
  selectionActive = false,
  onToggleSelect,
  onDelete,
  onCopy,
  onCopyImage,
  onOpenGallery,
}: {
  item: RoomItem;
  displayName?: string;
  folderPath?: string;
  nowMs: number;
  isImage: boolean;
  isMedia: boolean;
  readOnly?: boolean;
  selected?: boolean;
  selectionActive?: boolean;
  onToggleSelect?: (id: string, shiftKey: boolean) => void;
  onDelete: (id: string) => void;
  onCopy: (text: string, label?: string) => void;
  onCopyImage: (url: string) => void;
  onOpenGallery: (id: string) => void;
}) {
  const [imgError, setImgError] = useState(false);
  const [filePreviewOpen, setFilePreviewOpen] = useState(false);
  const [mediaPreviewOpen, setMediaPreviewOpen] = useState(false);
  const [hoverPos, setHoverPos] = useState<{ left: number; top: number } | null>(null);
  const hoverTimerRef = useRef<number | null>(null);

  const label = displayName ?? item.name;
  const inlineUrl = `/api/files/${encodeURIComponent(item.id)}`;
  const dlUrl = `/api/files/${encodeURIComponent(item.id)}?dl=1`;
  const ext = getExtensionLabel(label);
  const isVideo = item.mime.startsWith('video/');
  const filePreviewKind = !isImage && !isMedia ? getFilePreviewKind(item) : null;
  const canPreview = !item.burn && (isImage || isMedia || filePreviewKind !== null);
  const canHoverImage = isImage && !item.burn && !imgError;

  const clearHover = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoverPos(null);
  };

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!hoverPos) return;
    const dismiss = () => clearHover();
    window.addEventListener('scroll', dismiss, true);
    return () => window.removeEventListener('scroll', dismiss, true);
  }, [hoverPos]);

  useEffect(() => {
    if (!mediaPreviewOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMediaPreviewOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mediaPreviewOpen]);

  const handleThumbPointerEnter = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!canHoverImage || e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (hoverTimerRef.current !== null) window.clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = window.setTimeout(() => {
      const cardW = 264;
      const cardH = 248;
      const left = Math.min(rect.right + 12, window.innerWidth - cardW - 16);
      const centeredTop = rect.top + rect.height / 2 - cardH / 2;
      const top = Math.max(12, Math.min(centeredTop, window.innerHeight - cardH - 12));
      setHoverPos({ left, top });
    }, 95);
  };

  const handleOpenPreview = () => {
    clearHover();
    if (!canPreview) return;
    if (isImage) {
      onOpenGallery(item.id);
    } else if (isMedia) {
      setMediaPreviewOpen(true);
    } else if (filePreviewKind) {
      setFilePreviewOpen(true);
    }
  };

  return (
    <>
      <div
        data-shatter
        data-item-id={item.id}
        className={`group flex items-center gap-3 px-3.5 py-2.5 transition-colors ${
          selected
            ? 'bg-[var(--accent-soft)]/55 hover:bg-[var(--accent-soft)]/70'
            : item.burn
              ? 'bg-[var(--accent-soft)]/25 hover:bg-[var(--surface-2)]/70'
              : 'hover:bg-[var(--surface-2)]/70'
        }`}
      >
        {/* Selection checkbox */}
        {onToggleSelect && (
          <button
            type="button"
            role="checkbox"
            aria-checked={selected}
            aria-label={`Select ${label}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect(item.id, e.shiftKey);
            }}
            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border transition cursor-pointer ${
              selected
                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                : selectionActive
                  ? 'border-[var(--border-strong)] bg-[var(--surface-1)] hover:border-[var(--text-muted)]'
                  : 'border-[var(--border)] bg-transparent opacity-50 group-hover:opacity-100 hover:border-[var(--border-strong)]'
            }`}
          >
            {selected && <Check className="h-3 w-3 stroke-[2.5]" />}
          </button>
        )}

        {/* Thumbnail / file type icon */}
        <button
          type="button"
          onClick={handleOpenPreview}
          onPointerEnter={handleThumbPointerEnter}
          onPointerLeave={clearHover}
          disabled={!canPreview}
          aria-label={canPreview ? `Preview ${label}` : label}
          className={`flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-[3px] ${
            canPreview ? 'cursor-pointer' : 'cursor-default'
          } ${
            item.burn
              ? 'border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]'
              : isImage && !imgError
                ? 'border border-[var(--border)] bg-[var(--surface-2)]'
                : isMedia
                  ? 'border border-[var(--border)] bg-[var(--surface-2)] text-[var(--accent)]'
                  : 'border border-[var(--border)] border-l-2 border-l-[var(--accent)] bg-[var(--surface-2)] font-mono text-[9px] font-semibold tracking-tight text-[var(--text)]'
          }`}
        >
          {item.burn ? (
            <Flame className="h-3.5 w-3.5" />
          ) : isImage ? (
            imgError ? (
              <ImageOff className="h-3.5 w-3.5 text-[var(--text-subtle)]" />
            ) : (
              <img
                src={inlineUrl}
                alt={label}
                loading="lazy"
                draggable={false}
                onError={() => setImgError(true)}
                className="h-full w-full object-cover"
              />
            )
          ) : isMedia ? (
            isVideo ? (
              <Film className="h-3.5 w-3.5" />
            ) : (
              <Music className="h-3.5 w-3.5" />
            )
          ) : (
            <span>{ext}</span>
          )}
        </button>

        {/* Name + inline tags (and compact mobile metadata) */}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            {canPreview ? (
              <button
                type="button"
                onClick={handleOpenPreview}
                title={item.name}
                className="truncate text-left text-[13px] font-medium text-[var(--text)] transition hover:text-[var(--accent-text)] cursor-pointer"
              >
                {label}
              </button>
            ) : (
              <span title={item.name} className="truncate text-[13px] font-medium text-[var(--text)]">
                {label}
              </span>
            )}

            {item.burn && (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[2px] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-px font-mono text-[9px] font-medium uppercase tracking-wider text-[var(--accent-text)]">
                1×
              </span>
            )}

            {!item.burn && item.downloads > 0 && (
              <span
                title={`Downloaded ${item.downloads} ${item.downloads === 1 ? 'time' : 'times'}`}
                className="hidden sm:inline-flex shrink-0 items-center gap-0.5 font-mono text-[10px] tabular-nums text-[var(--text-subtle)]"
              >
                <Download className="h-2.5 w-2.5" />
                <span>{item.downloads}</span>
              </span>
            )}
          </div>

          {folderPath && (
            <p className="mt-0.5 truncate font-mono text-[10px] text-[var(--text-subtle)]">
              {folderPath}
            </p>
          )}

          {/* Mobile compact sub-row */}
          <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] tabular-nums text-[var(--text-subtle)] sm:hidden">
            <span>{formatBytes(item.size)}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate font-sans">{item.from.device}</span>
            <span aria-hidden="true">·</span>
            <span className="shrink-0">{formatRelativeTime(item.createdAt, nowMs)}</span>
          </div>
        </div>

        {/* Device / From column */}
        <div className="hidden w-32 shrink-0 truncate text-xs text-[var(--text-muted)] md:block">
          {item.from.device}
        </div>

        {/* Size column */}
        <div className="hidden w-20 shrink-0 text-right font-mono text-[11px] tabular-nums text-[var(--text-muted)] sm:block">
          {formatBytes(item.size)}
        </div>

        {/* Time column */}
        <div className="hidden w-16 shrink-0 text-right font-mono text-[11px] tabular-nums text-[var(--text-subtle)] xl:block">
          {formatRelativeTime(item.createdAt, nowMs)}
        </div>

        {/* Actions */}
        <div className="flex shrink-0 items-center justify-end gap-1 sm:w-[116px]">
          {canPreview && (
            <button
              type="button"
              onClick={handleOpenPreview}
              title={`Preview ${label}`}
              aria-label={`Preview ${label}`}
              className="hidden sm:flex h-7 w-7 items-center justify-center rounded-[3px] text-[var(--text-muted)] transition hover:bg-[var(--surface-3)] hover:text-[var(--text)] cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
          )}

          {isImage && !item.burn && (
            <button
              type="button"
              onClick={() => onCopyImage(inlineUrl)}
              title="Copy image to clipboard"
              aria-label={`Copy ${label} to clipboard`}
              className="hidden sm:flex h-7 w-7 items-center justify-center rounded-[3px] text-[var(--text-muted)] transition hover:bg-[var(--surface-3)] hover:text-[var(--text)] cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
          )}

          <a
            href={dlUrl}
            download={label}
            draggable={false}
            title={item.burn ? 'Download once (deleted after download)' : `Download ${label}`}
            aria-label={item.burn ? `Download ${label} once` : `Download ${label}`}
            className={`inline-flex h-7 items-center justify-center gap-1 rounded-[3px] transition active:scale-95 ${
              item.burn
                ? 'btn-accent px-2 text-[11px] font-medium'
                : 'w-7 text-[var(--text-muted)] hover:bg-[var(--surface-3)] hover:text-[var(--text)]'
            }`}
          >
            {item.burn ? (
              <>
                <Flame className="h-3 w-3" />
                <span>1×</span>
              </>
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
          </a>

          {!readOnly && (
            <button
              type="button"
              onClick={() => onDelete(item.id)}
              title="Delete"
              aria-label={`Delete ${label}`}
              className="flex h-7 w-7 items-center justify-center rounded-[3px] text-[var(--text-muted)] transition hover:bg-[var(--accent-soft)] hover:text-[var(--accent-text)] cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Hover thumbnail preview portal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {hoverPos && canHoverImage && (
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.12, ease: 'easeOut' }}
                style={{ left: hoverPos.left, top: hoverPos.top }}
                className="pointer-events-none fixed z-50 w-[264px] rounded-[4px] panel-surface p-1.5 shadow-[var(--shadow-float)]"
              >
                <div className="overflow-hidden rounded-[3px] bg-[var(--surface-2)]">
                  <img
                    src={inlineUrl}
                    alt={label}
                    className="max-h-[208px] w-full object-contain"
                  />
                </div>
                <div className="mt-1.5 flex items-baseline justify-between gap-2 px-1">
                  <span className="truncate text-[11px] font-medium text-[var(--text)]">
                    {label}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--text-subtle)]">
                    {formatBytes(item.size)}
                  </span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}

      {filePreviewKind && (
        <FilePreviewModal
          item={item}
          open={filePreviewOpen}
          onClose={() => setFilePreviewOpen(false)}
          onCopy={onCopy}
        />
      )}

      <AnimatePresence>
        {mediaPreviewOpen && isMedia && !item.burn && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Media preview: ${label}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={() => setMediaPreviewOpen(false)}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl overflow-hidden rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-1)] shadow-[var(--shadow-float)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--text)]">{label}</p>
                  <p className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                    {formatBytes(item.size)} · {item.from.device}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <a
                    href={dlUrl}
                    download={label}
                    draggable={false}
                    className="inline-flex h-8 items-center gap-1.5 rounded-[3px] btn-primary px-3 text-xs font-medium"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Save</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setMediaPreviewOpen(false)}
                    aria-label="Close preview"
                    className="flex h-8 w-8 items-center justify-center rounded-[3px] border border-[var(--border)] text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="bg-[var(--surface-2)] p-4">
                {isVideo ? (
                  <video
                    src={inlineUrl}
                    controls
                    autoPlay
                    className="max-h-[70dvh] w-full rounded-[3px] bg-black"
                  />
                ) : (
                  <audio src={inlineUrl} controls autoPlay className="w-full" />
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
