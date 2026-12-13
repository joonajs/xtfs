import {
  Archive,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FolderUp,
  Home,
  Minus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { splitItemPath } from '../lib/folders';
import { formatBytes } from '../lib/format';
import type { RevealedBurnItem, RoomItem, UploadTask } from '../lib/types';
import { downloadItemsAsZip } from '../lib/zip';
import type { ViewMode } from './ViewModeToggle';
import { FileCard } from './cards/FileCard';
import { FileRow } from './cards/FileRow';
import { FolderCard, FolderRow, type FolderGroup } from './cards/FolderEntry';
import { ImageCard } from './cards/ImageCard';
import { MediaCard } from './cards/MediaCard';
import { RevealedBurnCard } from './cards/RevealedBurnCard';
import { TextCard } from './cards/TextCard';
import { UploadingCard } from './cards/UploadingCard';

type FilterKind = 'all' | 'files' | 'media' | 'notes';
type SortField = 'createdAt' | 'name' | 'size';
type SortDir = 'asc' | 'desc';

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

function triggerSingleDownload(item: RoomItem) {
  const a = document.createElement('a');
  a.href = `/api/files/${encodeURIComponent(item.id)}?dl=1`;
  a.download = splitItemPath(item.name).basename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function ItemGrid({
  roomName,
  items,
  uploads,
  revealedNotes,
  readOnly = false,
  filesOnly = false,
  viewMode = 'rows',
  rightOffsetPx = 0,
  myPeerId,
  onPickFiles,
  onPickFolder,
  onDelete,
  onDeleteMany,
  onClearAll,
  onCopy,
  onCopyImage,
  onDismissUpload,
  onRevealBurnText,
  onDismissRevealedNote,
  onNotify,
}: {
  roomName: string;
  items: RoomItem[];
  uploads: UploadTask[];
  revealedNotes: RevealedBurnItem[];
  readOnly?: boolean;
  filesOnly?: boolean;
  viewMode?: ViewMode;
  rightOffsetPx?: number;
  myPeerId?: string;
  onPickFiles?: () => void;
  onPickFolder?: () => void;
  onDelete: (id: string) => void;
  onDeleteMany?: (ids: string[]) => Promise<void>;
  onClearAll: () => Promise<void>;
  onCopy: (text: string, label?: string) => void;
  onCopyImage: (url: string) => void;
  onDismissUpload: (tempId: string) => void;
  onRevealBurnText: (item: RoomItem) => Promise<string | null>;
  onDismissRevealedNote: (id: string) => void;
  onNotify?: (text: string, tone?: 'default' | 'burn' | 'error') => void;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [filter, setFilter] = useState<FilterKind>('all');
  const [query, setQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('createdAt');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [currentPath, setCurrentPath] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);
  const [batchDeleting, setBatchDeleting] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [galleryItemId, setGalleryItemId] = useState<string | null>(null);

  const clearTimerRef = useRef<number | null>(null);
  const batchDeleteTimerRef = useRef<number | null>(null);
  const lastClickedKeyRef = useRef<string | null>(null);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'name' ? 'asc' : 'desc');
    }
  };

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
      if (batchDeleteTimerRef.current !== null) window.clearTimeout(batchDeleteTimerRef.current);
    };
  }, []);

  // Prune stale selected IDs whenever room items change
  useEffect(() => {
    const existing = new Set(items.map((i) => i.id));
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (existing.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [items]);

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

  const isSearching = query.trim().length > 0;

  // Build folders & files for currentPath (flat search results when searching)
  const { visibleFolders, visibleFiles } = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;

    const sortFiles = (list: Array<{ item: RoomItem; basename: string; folderPath: string }>) => {
      if (viewMode !== 'rows') return list;
      return [...list].sort((a, b) => {
        if (sortField === 'name') {
          return (
            a.basename.localeCompare(b.basename, undefined, { numeric: true, sensitivity: 'base' }) *
            dir
          );
        }
        if (sortField === 'size') {
          return (a.item.size - b.item.size) * dir || b.item.createdAt - a.item.createdAt;
        }
        return (a.item.createdAt - b.item.createdAt) * dir;
      });
    };

    if (isSearching || !filesOnly) {
      const flat = filteredItems.map((item) => {
        const parsed = splitItemPath(item.name);
        return {
          item,
          basename: parsed.basename,
          folderPath: parsed.folders.length > 0 ? parsed.folders.join(' / ') : '',
        };
      });
      return { visibleFolders: [] as FolderGroup[], visibleFiles: sortFiles(flat) };
    }

    const folderMap = new Map<string, RoomItem[]>();
    const directFiles: Array<{ item: RoomItem; basename: string; folderPath: string }> = [];

    for (const item of filteredItems) {
      const { folders, basename } = splitItemPath(item.name);
      let matchesPrefix = true;
      for (let i = 0; i < currentPath.length; i++) {
        if (folders[i] !== currentPath[i]) {
          matchesPrefix = false;
          break;
        }
      }
      if (!matchesPrefix) continue;

      if (folders.length > currentPath.length) {
        const nextFolder = folders[currentPath.length]!;
        const bucket = folderMap.get(nextFolder);
        if (bucket) {
          bucket.push(item);
        } else {
          folderMap.set(nextFolder, [item]);
        }
      } else {
        directFiles.push({ item, basename, folderPath: '' });
      }
    }

    const folders: FolderGroup[] = Array.from(folderMap.entries()).map(([name, groupItems]) => {
      let totalSize = 0;
      let latestCreatedAt = 0;
      let downloadableCount = 0;
      const devices = new Set<string>();
      for (const it of groupItems) {
        totalSize += it.size;
        if (it.createdAt > latestCreatedAt) latestCreatedAt = it.createdAt;
        if (it.kind === 'file' && !it.burn) downloadableCount += 1;
        devices.add(it.from.device);
      }
      const deviceList = Array.from(devices);
      const deviceLabel =
        deviceList.length === 1 ? deviceList[0]! : `${deviceList.length} devices`;

      return {
        name,
        items: groupItems,
        totalSize,
        latestCreatedAt,
        deviceLabel,
        downloadableCount,
      };
    });

    folders.sort((a, b) => {
      if (sortField === 'size' && viewMode === 'rows') {
        return (a.totalSize - b.totalSize) * dir;
      }
      if (sortField === 'createdAt' && viewMode === 'rows') {
        return (a.latestCreatedAt - b.latestCreatedAt) * dir;
      }
      return (
        a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) *
        (sortField === 'name' && viewMode === 'rows' ? dir : 1)
      );
    });

    return {
      visibleFolders: folders,
      visibleFiles: sortFiles(directFiles),
    };
  }, [filteredItems, isSearching, filesOnly, currentPath, viewMode, sortField, sortDir]);

  // If the current folder no longer has items (e.g. deleted), step back cleanly
  useEffect(() => {
    if (
      currentPath.length > 0 &&
      !isSearching &&
      visibleFolders.length === 0 &&
      visibleFiles.length === 0
    ) {
      setCurrentPath((prev) => prev.slice(0, -1));
    }
  }, [currentPath.length, isSearching, visibleFolders.length, visibleFiles.length]);

  // Flat ordered entry keys for Shift+click range selection
  const selectableUnits = useMemo(() => {
    const units: Array<{ key: string; ids: string[] }> = [];
    for (const folder of visibleFolders) {
      units.push({ key: `folder:${folder.name}`, ids: folder.items.map((i) => i.id) });
    }
    for (const entry of visibleFiles) {
      units.push({ key: `item:${entry.item.id}`, ids: [entry.item.id] });
    }
    return units;
  }, [visibleFolders, visibleFiles]);

  const allVisibleIds = useMemo(() => {
    const out: string[] = [];
    for (const unit of selectableUnits) {
      out.push(...unit.ids);
    }
    return out;
  }, [selectableUnits]);

  const visibleSelectedCount = useMemo(() => {
    let count = 0;
    for (const id of allVisibleIds) {
      if (selectedIds.has(id)) count += 1;
    }
    return count;
  }, [allVisibleIds, selectedIds]);

  const headerSelectState: 'none' | 'partial' | 'all' =
    allVisibleIds.length === 0 || visibleSelectedCount === 0
      ? 'none'
      : visibleSelectedCount === allVisibleIds.length
        ? 'all'
        : 'partial';

  const toggleSelectUnit = useCallback(
    (unitKey: string, unitIds: string[], shiftKey: boolean) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        const allCurrentlySelected = unitIds.every((id) => next.has(id));

        if (shiftKey && lastClickedKeyRef.current) {
          const prevIdx = selectableUnits.findIndex((u) => u.key === lastClickedKeyRef.current);
          const currIdx = selectableUnits.findIndex((u) => u.key === unitKey);
          if (prevIdx !== -1 && currIdx !== -1) {
            const [start, end] = prevIdx < currIdx ? [prevIdx, currIdx] : [currIdx, prevIdx];
            const shouldSelect = !allCurrentlySelected;
            for (let i = start; i <= end; i++) {
              for (const id of selectableUnits[i]!.ids) {
                if (shouldSelect) next.add(id);
                else next.delete(id);
              }
            }
            return next;
          }
        }

        if (allCurrentlySelected) {
          for (const id of unitIds) next.delete(id);
        } else {
          for (const id of unitIds) next.add(id);
        }
        return next;
      });
      lastClickedKeyRef.current = unitKey;
    },
    [selectableUnits],
  );

  const toggleSelectAllVisible = useCallback(() => {
    if (allVisibleIds.length === 0) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (headerSelectState === 'all') {
        for (const id of allVisibleIds) next.delete(id);
      } else {
        for (const id of allVisibleIds) next.add(id);
      }
      return next;
    });
  }, [allVisibleIds, headerSelectState]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    setConfirmBatchDelete(false);
    lastClickedKeyRef.current = null;
  }, []);

  // Keyboard shortcuts: Ctrl/Cmd+A selects visible items, Esc clears selection
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (galleryItemId) return;
      const target = e.target as HTMLElement | null;
      const inInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        Boolean(target?.isContentEditable);
      if (inInput) return;

      if (e.key === 'Escape' && selectedIds.size > 0) {
        e.preventDefault();
        clearSelection();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a' && allVisibleIds.length > 0) {
        e.preventDefault();
        setSelectedIds(new Set(allVisibleIds));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [galleryItemId, selectedIds.size, allVisibleIds, clearSelection]);

  const selectedItems = useMemo(
    () => items.filter((item) => selectedIds.has(item.id)),
    [items, selectedIds],
  );

  const selectedDownloadableItems = useMemo(
    () => selectedItems.filter((item) => item.kind === 'file' && !item.burn),
    [selectedItems],
  );

  const selectedTotalBytes = useMemo(
    () => selectedItems.reduce((acc, item) => acc + item.size, 0),
    [selectedItems],
  );

  const handleDownloadSubset = useCallback(
    async (subset: RoomItem[], zipTitle: string) => {
      const downloadable = subset.filter((i) => i.kind === 'file' && !i.burn);
      if (downloadable.length === 0) {
        onNotify?.('Selected items are burn-once — download individually', 'burn');
        return;
      }
      if (downloadable.length === 1) {
        triggerSingleDownload(downloadable[0]!);
        return;
      }
      if (downloadable.length === downloadableFilesCount) {
        const a = document.createElement('a');
        a.href = '/api/archive.zip';
        a.download = `${roomName}.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        return;
      }
      if (zipping) return;
      setZipping(true);
      try {
        await downloadItemsAsZip(downloadable, `${zipTitle}.zip`);
        onNotify?.(`Downloaded ${downloadable.length} files as .zip`);
      } catch (err) {
        onNotify?.(err instanceof Error ? err.message : 'Failed to build archive', 'error');
      } finally {
        setZipping(false);
      }
    },
    [downloadableFilesCount, roomName, zipping, onNotify],
  );

  const handleBatchDeleteClick = async () => {
    if (batchDeleting || selectedItems.length === 0) return;
    if (!confirmBatchDelete) {
      setConfirmBatchDelete(true);
      if (batchDeleteTimerRef.current !== null) window.clearTimeout(batchDeleteTimerRef.current);
      batchDeleteTimerRef.current = window.setTimeout(() => setConfirmBatchDelete(false), 3000);
      return;
    }
    setBatchDeleting(true);
    setConfirmBatchDelete(false);
    if (batchDeleteTimerRef.current !== null) window.clearTimeout(batchDeleteTimerRef.current);
    const idsToRemove = selectedItems.map((i) => i.id);
    try {
      if (onDeleteMany) {
        await onDeleteMany(idsToRemove);
      } else {
        for (const id of idsToRemove) {
          onDelete(id);
        }
      }
      clearSelection();
    } finally {
      setBatchDeleting(false);
    }
  };

  const handleDeleteFolder = useCallback(
    async (folder: FolderGroup) => {
      const ids = folder.items.map((i) => i.id);
      if (onDeleteMany) {
        await onDeleteMany(ids);
      } else {
        for (const id of ids) onDelete(id);
      }
    },
    [onDelete, onDeleteMany],
  );

  const showFilterControls = items.length >= 4 || query.length > 0 || filter !== 'all';
  const showUploadButtons = !readOnly && Boolean(onPickFiles);
  const showBulkActions =
    downloadableFilesCount >= 1 || (!readOnly && items.length >= 2) || showUploadButtons;
  const showToolbar = showFilterControls || showBulkActions;

  const galleryImages = useMemo(
    () =>
      visibleFiles
        .map((e) => e.item)
        .filter((item) => item.kind === 'file' && !item.burn && isImageMime(item.mime)),
    [visibleFiles],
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
      clearSelection();
    } finally {
      setClearing(false);
    }
  };

  const tabs: Array<{ key: FilterKind; label: string; count: number }> = filesOnly
    ? [
        { key: 'all', label: 'All', count: counts.all },
        { key: 'files', label: 'Files', count: counts.files },
        { key: 'media', label: 'Media', count: counts.media },
      ]
    : [
        { key: 'all', label: 'All', count: counts.all },
        { key: 'files', label: 'Files', count: counts.files },
        { key: 'media', label: 'Media', count: counts.media },
        { key: 'notes', label: 'Notes', count: counts.notes },
      ];

  const selectionActive = selectedIds.size > 0;
  const hasVisibleRowsOrFolders = visibleFolders.length > 0 || visibleFiles.length > 0;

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
            {showUploadButtons && (
              <div className="inline-flex items-center">
                <button
                  type="button"
                  onClick={onPickFiles}
                  className={`inline-flex h-8 items-center gap-1.5 border border-[var(--border-strong)] bg-[var(--surface-1)] px-2.5 text-xs font-medium text-[var(--text)] transition hover:border-[var(--accent)]/60 hover:bg-[var(--surface-2)] active:scale-[0.98] cursor-pointer ${
                    onPickFolder ? 'rounded-l-[3px]' : 'rounded-[3px]'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
                  <span>Upload</span>
                </button>
                {onPickFolder && (
                  <button
                    type="button"
                    onClick={onPickFolder}
                    title="Upload folder"
                    aria-label="Upload folder"
                    className="-ml-px inline-flex h-8 w-8 items-center justify-center rounded-r-[3px] border border-[var(--border-strong)] bg-[var(--surface-1)] text-[var(--text-muted)] transition hover:border-[var(--accent)]/60 hover:bg-[var(--surface-2)] hover:text-[var(--text)] active:scale-[0.98] cursor-pointer"
                  >
                    <FolderUp className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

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
                  placeholder={filesOnly ? 'Filter files…' : 'Filter items…'}
                  aria-label={filesOnly ? 'Filter files' : 'Filter items'}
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

      {/* Folder breadcrumb bar */}
      {filesOnly && !isSearching && currentPath.length > 0 && (
        <nav
          aria-label="Folder breadcrumb"
          className="mb-3 flex items-center gap-1.5 overflow-x-auto rounded-[4px] border border-[var(--border)] bg-[var(--surface-1)] px-2.5 py-1.5 text-xs"
        >
          <button
            type="button"
            onClick={() => setCurrentPath((prev) => prev.slice(0, -1))}
            title="Go up one folder"
            aria-label="Go up one folder"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[3px] text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setCurrentPath([])}
            className="inline-flex shrink-0 items-center gap-1 rounded-[3px] px-1.5 py-0.5 text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
          >
            <Home className="h-3 w-3" />
            <span>Files</span>
          </button>

          {currentPath.map((segment, idx) => {
            const isLast = idx === currentPath.length - 1;
            return (
              <span key={`${segment}-${idx}`} className="inline-flex shrink-0 items-center gap-1">
                <ChevronRight className="h-3 w-3 text-[var(--text-subtle)]" />
                {isLast ? (
                  <span className="px-1 font-medium text-[var(--text)]">{segment}</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCurrentPath(currentPath.slice(0, idx + 1))}
                    className="rounded-[3px] px-1.5 py-0.5 text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
                  >
                    {segment}
                  </button>
                )}
              </span>
            );
          })}
        </nav>
      )}

      {viewMode === 'rows' && hasVisibleRowsOrFolders ? (
        <div data-shatter className="card-surface overflow-hidden rounded-[4px]">
          <div className="flex items-center gap-3 border-b border-[var(--border)] bg-[var(--surface-2)]/60 px-3.5 py-2 font-mono text-[10px] uppercase tracking-wider text-[var(--text-subtle)] select-none">
            <button
              type="button"
              role="checkbox"
              aria-checked={
                headerSelectState === 'partial' ? 'mixed' : headerSelectState === 'all'
              }
              aria-label="Select all visible items"
              onClick={toggleSelectAllVisible}
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border transition cursor-pointer ${
                headerSelectState !== 'none'
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                  : 'border-[var(--border-strong)] bg-transparent hover:border-[var(--text-muted)]'
              }`}
            >
              {headerSelectState === 'all' && <Check className="h-3 w-3 stroke-[2.5]" />}
              {headerSelectState === 'partial' && <Minus className="h-3 w-3 stroke-[2.5]" />}
            </button>

            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => toggleSort('name')}
                className="inline-flex items-center gap-1 uppercase tracking-wider transition hover:text-[var(--text)] cursor-pointer"
              >
                <span>Name</span>
                {sortField === 'name' &&
                  (sortDir === 'asc' ? (
                    <ArrowUp className="h-2.5 w-2.5 text-[var(--accent)]" />
                  ) : (
                    <ArrowDown className="h-2.5 w-2.5 text-[var(--accent)]" />
                  ))}
              </button>
            </div>
            <div className="hidden w-32 shrink-0 md:block">Device</div>
            <div className="hidden w-20 shrink-0 text-right sm:block">
              <button
                type="button"
                onClick={() => toggleSort('size')}
                className="inline-flex items-center justify-end gap-1 uppercase tracking-wider transition hover:text-[var(--text)] cursor-pointer"
              >
                <span>Size</span>
                {sortField === 'size' &&
                  (sortDir === 'asc' ? (
                    <ArrowUp className="h-2.5 w-2.5 text-[var(--accent)]" />
                  ) : (
                    <ArrowDown className="h-2.5 w-2.5 text-[var(--accent)]" />
                  ))}
              </button>
            </div>
            <div className="hidden w-16 shrink-0 text-right xl:block">
              <button
                type="button"
                onClick={() => toggleSort('createdAt')}
                className="inline-flex items-center justify-end gap-1 uppercase tracking-wider transition hover:text-[var(--text)] cursor-pointer"
              >
                <span>Added</span>
                {sortField === 'createdAt' &&
                  (sortDir === 'asc' ? (
                    <ArrowUp className="h-2.5 w-2.5 text-[var(--accent)]" />
                  ) : (
                    <ArrowDown className="h-2.5 w-2.5 text-[var(--accent)]" />
                  ))}
              </button>
            </div>
            <div className="w-[60px] shrink-0 text-right sm:w-[116px]">Actions</div>
          </div>

          <div className="divide-y divide-[var(--border)]">
            <AnimatePresence initial={false}>
              {visibleFolders.map((folder) => {
                const folderIds = folder.items.map((i) => i.id);
                const selectedInFolder = folderIds.filter((id) => selectedIds.has(id)).length;
                const folderSelectState =
                  selectedInFolder === 0
                    ? 'none'
                    : selectedInFolder === folderIds.length
                      ? 'all'
                      : 'partial';
                return (
                  <motion.div
                    key={`folder-${folder.name}`}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.12, ease: 'easeOut' }}
                  >
                    <FolderRow
                      folder={folder}
                      nowMs={nowMs}
                      readOnly={readOnly}
                      selectState={folderSelectState}
                      selectionActive={selectionActive}
                      downloading={zipping}
                      onOpen={() => setCurrentPath((prev) => [...prev, folder.name])}
                      onToggleSelect={(shiftKey) =>
                        toggleSelectUnit(`folder:${folder.name}`, folderIds, shiftKey)
                      }
                      onDownloadFolder={() => void handleDownloadSubset(folder.items, folder.name)}
                      onDeleteFolder={() => void handleDeleteFolder(folder)}
                    />
                  </motion.div>
                );
              })}

              {visibleFiles.map(({ item, basename, folderPath }) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.12, ease: 'easeOut' }}
                >
                  <FileRow
                    item={item}
                    displayName={basename}
                    folderPath={folderPath}
                    nowMs={nowMs}
                    isImage={isImageMime(item.mime)}
                    isMedia={isMediaMime(item.mime)}
                    readOnly={readOnly}
                    selected={selectedIds.has(item.id)}
                    selectionActive={selectionActive}
                    onToggleSelect={(id, shiftKey) => toggleSelectUnit(`item:${id}`, [id], shiftKey)}
                    onDelete={onDelete}
                    onCopy={onCopy}
                    onCopyImage={onCopyImage}
                    onOpenGallery={setGalleryItemId}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 items-start gap-3.5 sm:grid-cols-2 ${
            filesOnly ? 'xl:grid-cols-3 2xl:grid-cols-4' : 'lg:grid-cols-3'
          }`}
        >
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

            {visibleFolders.map((folder) => {
              const folderIds = folder.items.map((i) => i.id);
              const selectedInFolder = folderIds.filter((id) => selectedIds.has(id)).length;
              const folderSelectState =
                selectedInFolder === 0
                  ? 'none'
                  : selectedInFolder === folderIds.length
                    ? 'all'
                    : 'partial';
              return (
                <motion.div
                  key={`folder-${folder.name}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.14, ease: 'easeOut' }}
                >
                  <FolderCard
                    folder={folder}
                    nowMs={nowMs}
                    readOnly={readOnly}
                    selectState={folderSelectState}
                    selectionActive={selectionActive}
                    downloading={zipping}
                    onOpen={() => setCurrentPath((prev) => [...prev, folder.name])}
                    onToggleSelect={(shiftKey) =>
                      toggleSelectUnit(`folder:${folder.name}`, folderIds, shiftKey)
                    }
                    onDownloadFolder={() => void handleDownloadSubset(folder.items, folder.name)}
                    onDeleteFolder={() => void handleDeleteFolder(folder)}
                  />
                </motion.div>
              );
            })}

            {visibleFiles.map(({ item }) => {
              const isSelected = selectedIds.has(item.id);
              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.14, ease: 'easeOut' }}
                  className={`group/sel relative rounded-[4px] ${
                    isSelected ? 'ring-1 ring-[var(--accent)]' : ''
                  }`}
                >
                  {item.kind !== 'text' && (
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isSelected}
                      aria-label={`Select ${item.name}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelectUnit(`item:${item.id}`, [item.id], e.shiftKey);
                      }}
                      className={`absolute top-2.5 left-2.5 z-20 flex h-5 w-5 items-center justify-center rounded-[3px] border shadow-sm transition cursor-pointer ${
                        isSelected
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-white opacity-100'
                          : selectionActive
                            ? 'border-[var(--border-strong)] bg-[var(--surface-panel)] opacity-100 backdrop-blur-sm hover:border-[var(--text)]'
                            : 'border-[var(--border-strong)] bg-[var(--surface-panel)] opacity-0 backdrop-blur-sm group-hover/sel:opacity-100 hover:border-[var(--text)]'
                      }`}
                    >
                      {isSelected && <Check className="h-3 w-3 stroke-[2.5]" />}
                    </button>
                  )}

                  {item.kind === 'text' ? (
                    <TextCard
                      item={item}
                      nowMs={nowMs}
                      readOnly={readOnly}
                      isSelf={Boolean(myPeerId && item.from.peerId === myPeerId)}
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
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {showFilterControls &&
        !hasVisibleRowsOrFolders &&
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

      {/* Floating Multi-Select Batch Action Bar */}
      <AnimatePresence>
        {selectedItems.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            style={rightOffsetPx > 0 ? { right: rightOffsetPx } : undefined}
            className={`pointer-events-none fixed left-0 z-35 flex justify-center px-4 ${
              rightOffsetPx > 0 ? 'bottom-5' : 'right-0 bottom-[70px]'
            }`}
          >
            <div className="pointer-events-auto inline-flex items-center gap-2 rounded-[4px] panel-surface px-3 py-1.5 shadow-[var(--shadow-float)]">
              <div className="flex items-center gap-2 pr-1 text-xs">
                <span className="font-medium text-[var(--text)] tabular-nums">
                  {selectedItems.length} selected
                </span>
                <span className="hidden font-mono text-[11px] tabular-nums text-[var(--text-subtle)] sm:inline">
                  {formatBytes(selectedTotalBytes)}
                </span>
              </div>

              <span className="h-4 w-px bg-[var(--border)]" aria-hidden="true" />

              {selectedDownloadableItems.length > 0 && (
                <button
                  type="button"
                  disabled={zipping}
                  onClick={() =>
                    void handleDownloadSubset(
                      selectedDownloadableItems,
                      `${roomName}-selected`,
                    )
                  }
                  className="inline-flex h-7 items-center gap-1.5 rounded-[3px] border border-[var(--border-strong)] bg-[var(--surface-1)] px-2.5 text-xs font-medium text-[var(--text)] transition hover:bg-[var(--surface-2)] active:scale-[0.98] cursor-pointer disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span>
                    {zipping
                      ? 'Zipping…'
                      : selectedDownloadableItems.length === 1
                        ? 'Download'
                        : 'Download .zip'}
                  </span>
                </button>
              )}

              {!readOnly && (
                <button
                  type="button"
                  disabled={batchDeleting}
                  onClick={() => void handleBatchDeleteClick()}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-[3px] border px-2.5 text-xs font-medium transition active:scale-[0.98] cursor-pointer disabled:opacity-50 ${
                    confirmBatchDelete
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)] hover:border-[var(--accent)]'
                  }`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>
                    {batchDeleting
                      ? 'Deleting…'
                      : confirmBatchDelete
                        ? `Delete ${selectedItems.length}?`
                        : 'Delete'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={clearSelection}
                title="Clear selection (Esc)"
                aria-label="Clear selection"
                className="flex h-7 w-7 items-center justify-center rounded-[3px] text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Image Lightbox Gallery */}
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
                <p className="truncate text-sm font-medium">
                  {splitItemPath(activeImage.name).basename}
                </p>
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
                  download={splitItemPath(activeImage.name).basename}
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
