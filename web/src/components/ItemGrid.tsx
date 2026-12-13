import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { formatBytes } from '../lib/format';
import type { RevealedBurnItem, RoomItem, UploadTask } from '../lib/types';
import { FileCard } from './cards/FileCard';
import { ImageCard } from './cards/ImageCard';
import { MediaCard } from './cards/MediaCard';
import { RevealedBurnCard } from './cards/RevealedBurnCard';
import { TextCard } from './cards/TextCard';
import { UploadingCard } from './cards/UploadingCard';

type FilterKind = 'all' | 'files' | 'media' | 'notes';

function isImageMime(mime: string): boolean {
  const base = (mime.split(';')[0] ?? '').trim().toLowerCase();
  return (
    base === 'image/png' ||
    base === 'image/jpeg' ||
    base === 'image/gif' ||
    base === 'image/webp' ||
    base === 'image/avif'
  );
}

function isMediaMime(mime: string): boolean {
  const base = (mime.split(';')[0] ?? '').trim().toLowerCase();
  return base === 'video/mp4' || base === 'video/webm' || base.startsWith('audio/');
}

function getCategory(item: RoomItem): Exclude<FilterKind, 'all'> {
  if (item.kind === 'text') return 'notes';
  if (isImageMime(item.mime) || isMediaMime(item.mime)) return 'media';
  return 'files';
}

export function ItemGrid({
  roomName,
  items,
  uploads,
  revealedNotes,
  readOnly = false,
  onDelete,
  onClearAll,
  onCopy,
  onCopyImage,
  onDismissUpload,
  onRevealBurnText,
  onDismissRevealedNote,
}: {
  roomName: string;
  items: RoomItem[];
  uploads: UploadTask[];
  revealedNotes: RevealedBurnItem[];
  readOnly?: boolean;
  onDelete: (id: string) => void;
  onClearAll: () => Promise<void>;
  onCopy: (text: string, label?: string) => void;
  onCopyImage: (url: string) => void;
  onDismissUpload: (tempId: string) => void;
  onRevealBurnText: (item: RoomItem) => Promise<string | null>;
  onDismissRevealedNote: (id: string) => void;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [filter, setFilter] = useState<FilterKind>('all');
  const [query, setQuery] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [galleryItemId, setGalleryItemId] = useState<string | null>(null);
  const clearTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
    };
  }, []);

  const counts = useMemo(() => {
    const c = { all: items.length, files: 0, media: 0, notes: 0 };
    for (const item of items) {
      c[getCategory(item)] += 1;
    }
    return c;
  }, [items]);

  const downloadableFilesCount = useMemo(
    () => items.filter((item) => item.kind === 'file' && !item.burn).length,
    [items],
  );

  useEffect(() => {
    if (filter !== 'all' && counts[filter] === 0) {
      setFilter('all');
    }
  }, [filter, counts]);

  const showFilterControls = items.length >= 4 || query.length > 0 || filter !== 'all';
  const showBulkActions = downloadableFilesCount >= 1 || (!readOnly && items.length >= 2);
  const showToolbar = showFilterControls || showBulkActions;

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== 'all' && getCategory(item) !== filter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.from.device.toLowerCase().includes(q) ||
        (item.text ? item.text.toLowerCase().includes(q) : false)
      );
    });
  }, [items, filter, query]);

  const galleryImages = useMemo(
    () => filteredItems.filter((item) => item.kind === 'file' && !item.burn && isImageMime(item.mime)),
    [filteredItems],
  );

  const galleryIndex = useMemo(() => {
    if (!galleryItemId) return -1;
    return galleryImages.findIndex((img) => img.id === galleryItemId);
  }, [galleryImages, galleryItemId]);

  const activeImage = galleryIndex >= 0 ? galleryImages[galleryIndex] ?? null : null;

  useEffect(() => {
    if (galleryItemId && galleryIndex === -1) {
      setGalleryItemId(null);
    }
  }, [galleryItemId, galleryIndex]);

  useEffect(() => {
    if (!activeImage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setGalleryItemId(null);
      } else if (e.key === 'ArrowLeft' && galleryImages.length > 1) {
        e.preventDefault();
        const prevIdx = (galleryIndex - 1 + galleryImages.length) % galleryImages.length;
        setGalleryItemId(galleryImages[prevIdx]!.id);
      } else if (e.key === 'ArrowRight' && galleryImages.length > 1) {
        e.preventDefault();
        const nextIdx = (galleryIndex + 1) % galleryImages.length;
        setGalleryItemId(galleryImages[nextIdx]!.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeImage, galleryImages, galleryIndex]);

  const handleClearClick = async () => {
    if (clearing) return;
    if (!confirmClear) {
      setConfirmClear(true);
      if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = window.setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    setClearing(true);
    setConfirmClear(false);
    if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
    try {
      await onClearAll();
    } finally {
      setClearing(false);
    }
  };

  const tabs: Array<{ key: FilterKind; label: string; count: number }> = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'files', label: 'Files', count: counts.files },
    { key: 'media', label: 'Media', count: counts.media },
    { key: 'notes', label: 'Notes', count: counts.notes },
  ];

  return (
    <div>
      {uploads.length > 0 && (
        <div className="mb-4 space-y-2">
          {uploads.map((task) => (
            <UploadingCard key={task.tempId} task={task} onDismiss={onDismissUpload} />
          ))}
        </div>
      )}

      {showToolbar && (
        <div
          data-shatter
          className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {showFilterControls &&
              tabs
                .filter((t) => t.key === 'all' || t.count > 0)
                .map((tab) => {
                  const active = filter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setFilter(tab.key)}
                      className={`inline-flex h-7 items-center gap-1.5 rounded-[3px] border px-2.5 text-xs font-medium transition cursor-pointer ${
                        active
                          ? 'border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)]'
                          : 'border-transparent text-[var(--text-muted)] hover:border-[var(--border)] hover:bg-[var(--surface-1)] hover:text-[var(--text)]'
                      }`}
                    >
                      <span>{tab.label}</span>
                      <span className="font-mono text-[10px] tabular-nums text-[var(--text-subtle)]">
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {downloadableFilesCount >= 1 && (
              <a
                href="/api/archive.zip"
                download={`${roomName}.zip`}
                draggable={false}
                className="inline-flex h-8 items-center gap-1.5 rounded-[3px] border border-[var(--border-strong)] bg-[var(--surface-1)] px-2.5 text-xs font-medium text-[var(--text)] transition hover:bg-[var(--surface-2)]"
              >
                <Archive className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                <span>Download all ({downloadableFilesCount})</span>
              </a>
            )}

            {!readOnly && items.length >= 2 && (
              <button
                type="button"
                disabled={clearing}
                onClick={() => void handleClearClick()}
                className={`inline-flex h-8 items-center gap-1.5 rounded-[3px] border px-2.5 text-xs font-medium transition cursor-pointer disabled:opacity-50 ${
                  confirmClear
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                    : 'border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-muted)] hover:border-[var(--accent-border)] hover:text-[var(--accent-text)]'
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{clearing ? 'Clearing…' : confirmClear ? 'Confirm clear?' : 'Clear all'}</span>
              </button>
            )}

            {showFilterControls && (
              <div className="relative w-full sm:w-52">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-subtle)]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter items…"
                  aria-label="Filter items"
                  className="h-8 w-full rounded-[3px] border border-[var(--border)] bg-[var(--surface-1)] pl-8 pr-7 text-xs text-[var(--text)] placeholder:text-[var(--text-subtle)] transition focus:border-[var(--accent)]/60 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear filter"
                    className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-[2px] text-[var(--text-subtle)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        <AnimatePresence initial={false}>
          {revealedNotes.map((note) => (
            <motion.div
              key={`revealed-${note.id}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.14, ease: 'easeOut' }}
            >
              <RevealedBurnCard
                note={note}
                nowMs={nowMs}
                onCopy={onCopy}
                onDismiss={onDismissRevealedNote}
              />
            </motion.div>
          ))}

          {filteredItems.map((item) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.14, ease: 'easeOut' }}
            >
              {item.kind === 'text' ? (
                <TextCard
                  item={item}
                  nowMs={nowMs}
                  readOnly={readOnly}
                  onCopy={onCopy}
                  onDelete={onDelete}
                  onRevealBurnText={onRevealBurnText}
                />
              ) : isImageMime(item.mime) ? (
                <ImageCard
                  item={item}
                  nowMs={nowMs}
                  readOnly={readOnly}
                  onDelete={onDelete}
                  onCopyImage={onCopyImage}
                  onOpenGallery={setGalleryItemId}
                />
              ) : isMediaMime(item.mime) ? (
                <MediaCard item={item} nowMs={nowMs} readOnly={readOnly} onDelete={onDelete} />
              ) : (
                <FileCard
                  item={item}
                  nowMs={nowMs}
                  readOnly={readOnly}
                  onCopy={onCopy}
                  onDelete={onDelete}
                />
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {showFilterControls &&
        filteredItems.length === 0 &&
        uploads.length === 0 &&
        revealedNotes.length === 0 && (
          <div className="py-12 text-center">
            <p className="text-xs text-[var(--text-muted)]">No matching items</p>
            <button
              type="button"
              onClick={() => {
                setFilter('all');
                setQuery('');
              }}
              className="mt-2 text-xs font-medium text-[var(--accent-text)] underline underline-offset-4 cursor-pointer"
            >
              Reset filter
            </button>
          </div>
        )}

      <AnimatePresence>
        {activeImage && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Image preview: ${activeImage.name}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={() => setGalleryItemId(null)}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/88 p-4 backdrop-blur-sm"
          >
            <div
              className="mb-3 flex w-full max-w-4xl items-center justify-between gap-3 text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{activeImage.name}</p>
                <p className="font-mono text-xs tabular-nums text-white/60">
                  {formatBytes(activeImage.size)}
                  {galleryImages.length > 1
                    ? ` · ${galleryIndex + 1} / ${galleryImages.length}`
                    : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onCopyImage(`/api/files/${encodeURIComponent(activeImage.id)}`)
                  }
                  className="inline-flex h-9 items-center gap-1.5 rounded-[3px] bg-white/12 px-3 text-xs font-medium text-white transition hover:bg-white/20 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Copy</span>
                </button>
                <a
                  href={`/api/files/${encodeURIComponent(activeImage.id)}?dl=1`}
                  download={activeImage.name}
                  draggable={false}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[3px] bg-white/12 px-3 text-xs font-medium text-white transition hover:bg-white/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Save</span>
                </a>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      const deletedId = activeImage.id;
                      if (galleryImages.length > 1) {
                        const nextIdx = (galleryIndex + 1) % galleryImages.length;
                        setGalleryItemId(galleryImages[nextIdx]!.id);
                      } else {
                        setGalleryItemId(null);
                      }
                      onDelete(deletedId);
                    }}
                    aria-label="Delete image"
                    className="flex h-9 w-9 items-center justify-center rounded-[3px] bg-white/10 text-white transition hover:bg-[var(--accent)] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setGalleryItemId(null)}
                  aria-label="Close lightbox"
                  className="flex h-9 w-9 items-center justify-center rounded-[3px] bg-white/10 text-white transition hover:bg-white/20 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="relative flex w-full max-w-5xl items-center justify-center">
              {galleryImages.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const prevIdx =
                      (galleryIndex - 1 + galleryImages.length) % galleryImages.length;
                    setGalleryItemId(galleryImages[prevIdx]!.id);
                  }}
                  aria-label="Previous image"
                  className="absolute left-0 z-10 flex h-10 w-10 items-center justify-center rounded-[3px] bg-black/60 text-white backdrop-blur-sm transition hover:bg-black/85 cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}

              <motion.img
                key={activeImage.id}
                initial={{ scale: 0.97, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.97, opacity: 0 }}
                transition={{ duration: 0.15 }}
                src={`/api/files/${encodeURIComponent(activeImage.id)}`}
                alt={activeImage.name}
                draggable={false}
                onClick={(e) => e.stopPropagation()}
                className="max-h-[80dvh] max-w-full select-none rounded-[4px] object-contain"
              />

              {galleryImages.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const nextIdx = (galleryIndex + 1) % galleryImages.length;
                    setGalleryItemId(galleryImages[nextIdx]!.id);
                  }}
                  aria-label="Next image"
                  className="absolute right-0 z-10 flex h-10 w-10 items-center justify-center rounded-[3px] bg-black/60 text-white backdrop-blur-sm transition hover:bg-black/85 cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
