import { Search, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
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
  items,
  uploads,
  revealedNotes,
  onDelete,
  onCopy,
  onDismissUpload,
  onRevealBurnText,
  onDismissRevealedNote,
}: {
  items: RoomItem[];
  uploads: UploadTask[];
  revealedNotes: RevealedBurnItem[];
  onDelete: (id: string) => void;
  onCopy: (text: string, label?: string) => void;
  onDismissUpload: (tempId: string) => void;
  onRevealBurnText: (item: RoomItem) => Promise<string | null>;
  onDismissRevealedNote: (id: string) => void;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [filter, setFilter] = useState<FilterKind>('all');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const counts = useMemo(() => {
    const c = { all: items.length, files: 0, media: 0, notes: 0 };
    for (const item of items) {
      c[getCategory(item)] += 1;
    }
    return c;
  }, [items]);

  useEffect(() => {
    if (filter !== 'all' && counts[filter] === 0) {
      setFilter('all');
    }
  }, [filter, counts]);

  const showToolbar = items.length >= 4 || query.length > 0 || filter !== 'all';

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
          <div className="flex flex-wrap items-center gap-1">
            {tabs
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

          <div className="relative w-full sm:w-56">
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
                  onCopy={onCopy}
                  onDelete={onDelete}
                  onRevealBurnText={onRevealBurnText}
                />
              ) : isImageMime(item.mime) ? (
                <ImageCard item={item} nowMs={nowMs} onDelete={onDelete} />
              ) : isMediaMime(item.mime) ? (
                <MediaCard item={item} nowMs={nowMs} onDelete={onDelete} />
              ) : (
                <FileCard item={item} nowMs={nowMs} onDelete={onDelete} />
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {showToolbar &&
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
    </div>
  );
}
