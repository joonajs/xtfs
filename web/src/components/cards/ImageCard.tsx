import { Download, Flame, Maximize2, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { formatBytes, middleEllipsis } from '../../lib/format';
import type { RoomItem } from '../../lib/types';
import { BurnBadge } from '../BurnBadge';
import { CardMeta } from './CardMeta';

export function ImageCard({
  item,
  nowMs,
  onDelete,
}: {
  item: RoomItem;
  nowMs: number;
  onDelete: (id: string) => void;
}) {
  const [lightbox, setLightbox] = useState(false);
  const inlineUrl = `/api/files/${encodeURIComponent(item.id)}`;
  const dlUrl = `/api/files/${encodeURIComponent(item.id)}?dl=1`;

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightbox]);

  if (item.burn) {
    return (
      <div className="group rounded-[18px] card-surface p-4">
        <div className="mb-3">
          <BurnBadge label="Burn photo" />
        </div>
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#ff5a3c]/30 bg-[#ff5a3c]/[0.06] px-4 py-7 text-center">
          <Flame className="h-6 w-6 text-[#ff5a3c]" />
          <p className="mt-2 truncate max-w-full text-sm font-medium text-[var(--text)]">
            {middleEllipsis(item.name, 32)}
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-[var(--text-muted)]">
            {formatBytes(item.size)} · hidden until downloaded
          </p>
          <a
            href={dlUrl}
            download={item.name}
            className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#ff5a3c] px-4 text-xs font-medium text-white transition hover:opacity-95 active:scale-[0.98]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download once</span>
          </a>
        </div>
        <CardMeta item={item} nowMs={nowMs} hideDownload onDelete={onDelete} />
      </div>
    );
  }

  return (
    <>
      <div className="group overflow-hidden rounded-[18px] card-surface p-3">
        <div className="relative overflow-hidden rounded-xl bg-[var(--surface-2)]">
          <button
            type="button"
            onClick={() => setLightbox(true)}
            className="block w-full cursor-zoom-in focus:outline-none"
            aria-label={`Preview ${item.name}`}
          >
            <img
              src={inlineUrl}
              alt={item.name}
              loading="lazy"
              className="max-h-80 w-full object-cover transition duration-300 group-hover:scale-[1.015]"
            />
          </button>
          <button
            type="button"
            onClick={() => setLightbox(true)}
            aria-label="Open full view"
            className="card-actions absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-lg bg-black/55 text-white backdrop-blur-md transition hover:bg-black/75 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-2.5 flex items-baseline justify-between gap-2 px-0.5">
          <p title={item.name} className="truncate text-xs font-medium text-[var(--text)]">
            {middleEllipsis(item.name, 28)}
          </p>
          <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-subtle)]">
            {formatBytes(item.size)}
          </span>
        </div>

        <div className="px-0.5">
          <CardMeta item={item} nowMs={nowMs} downloadHref={dlUrl} onDelete={onDelete} />
        </div>
      </div>

      <AnimatePresence>
        {lightbox && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => setLightbox(false)}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/85 p-4 backdrop-blur-lg"
          >
            <div
              className="mb-3 flex w-full max-w-4xl items-center justify-between gap-3 text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{item.name}</p>
                <p className="text-xs tabular-nums text-white/60">{formatBytes(item.size)}</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={dlUrl}
                  download={item.name}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-xs font-medium text-white transition hover:bg-white/25"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setLightbox(false);
                    onDelete(item.id);
                  }}
                  aria-label="Delete image"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white transition hover:bg-[#ff5a3c] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightbox(false)}
                  aria-label="Close lightbox"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-white transition hover:bg-white/25 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <motion.img
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 360, damping: 30 }}
              src={inlineUrl}
              alt={item.name}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[82dvh] max-w-full rounded-2xl object-contain shadow-2xl"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
