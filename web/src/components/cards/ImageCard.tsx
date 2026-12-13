import { Download, Flame, ImageOff, Maximize2, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { formatBytes, middleEllipsis } from '../../lib/format';
import type { RoomItem } from '../../lib/types';
import { BurnBadge } from '../BurnBadge';
import { CardMeta } from './CardMeta';
import { CardShell } from './CardShell';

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
  const [imgState, setImgState] = useState<'loading' | 'loaded' | 'error'>('loading');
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
      <CardShell itemId={item.id} burn>
        <div className="mb-3">
          <BurnBadge label="One-time photo" />
        </div>
        <div className="flex flex-col items-center justify-center rounded-[3px] border border-dashed border-[var(--accent-border)] bg-[var(--surface-2)]/70 px-4 py-6 text-center">
          <Flame className="h-4 w-4 text-[var(--accent)]" />
          <p className="mt-2 max-w-full truncate text-sm font-medium text-[var(--text)]">
            {middleEllipsis(item.name, 30)}
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
            {formatBytes(item.size)} · Hidden until downloaded
          </p>
          <a
            href={dlUrl}
            download={item.name}
            draggable={false}
            className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-[3px] btn-accent px-3.5 text-xs font-medium transition active:scale-[0.98]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download once</span>
          </a>
        </div>
        <CardMeta item={item} nowMs={nowMs} hideDownload onDelete={onDelete} />
      </CardShell>
    );
  }

  return (
    <>
      <CardShell itemId={item.id} className="p-3">
        <div className="relative h-52 overflow-hidden rounded-[3px] bg-[var(--surface-2)]">
          {imgState === 'error' ? (
            <div className="flex h-full flex-col items-center justify-center gap-1.5 text-xs text-[var(--text-subtle)]">
              <ImageOff className="h-5 w-5" />
              <span>Preview unavailable</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setLightbox(true)}
              className="block h-full w-full cursor-zoom-in focus:outline-none"
              aria-label={`Preview ${item.name}`}
            >
              <img
                src={inlineUrl}
                alt={item.name}
                loading="lazy"
                draggable={false}
                onLoad={() => setImgState('loaded')}
                onError={() => setImgState('error')}
                className={`h-full w-full select-none object-cover transition duration-200 ${
                  imgState === 'loaded' ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </button>
          )}

          {imgState === 'loaded' && (
            <button
              type="button"
              onClick={() => setLightbox(true)}
              aria-label="Open full view"
              className="card-actions absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-[3px] bg-black/75 text-white backdrop-blur-sm transition hover:bg-black/95 cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="mt-2.5 flex items-baseline justify-between gap-2 px-0.5">
          <p title={item.name} className="truncate text-xs font-medium text-[var(--text)]">
            {middleEllipsis(item.name, 28)}
          </p>
          <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-subtle)]">
            {formatBytes(item.size)}
          </span>
        </div>

        <div className="px-0.5">
          <CardMeta item={item} nowMs={nowMs} downloadHref={dlUrl} onDelete={onDelete} />
        </div>
      </CardShell>

      <AnimatePresence>
        {lightbox && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Image preview: ${item.name}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={() => setLightbox(false)}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/88 p-4 backdrop-blur-sm"
          >
            <div
              className="mb-3 flex w-full max-w-4xl items-center justify-between gap-3 text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{item.name}</p>
                <p className="font-mono text-xs tabular-nums text-white/60">
                  {formatBytes(item.size)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={dlUrl}
                  download={item.name}
                  draggable={false}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[3px] bg-white/12 px-3 text-xs font-medium text-white transition hover:bg-white/20"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Save</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setLightbox(false);
                    onDelete(item.id);
                  }}
                  aria-label="Delete image"
                  className="flex h-9 w-9 items-center justify-center rounded-[3px] bg-white/10 text-white transition hover:bg-[var(--accent)] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightbox(false)}
                  aria-label="Close lightbox"
                  className="flex h-9 w-9 items-center justify-center rounded-[3px] bg-white/10 text-white transition hover:bg-white/20 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <motion.img
              initial={{ scale: 0.97, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.97, opacity: 0 }}
              transition={{ duration: 0.15 }}
              src={inlineUrl}
              alt={item.name}
              draggable={false}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[80dvh] max-w-full select-none rounded-[4px] object-contain"
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
