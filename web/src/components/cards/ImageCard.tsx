import { Download, Flame, Maximize2, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { formatBytes, middleEllipsis } from '../../lib/format';
import type { RoomItem } from '../../lib/types';
import { BurnBadge } from '../BurnBadge';
import { CornerBrackets } from '../CornerBrackets';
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
          <BurnBadge label="1× BURN IMAGE" />
        </div>
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#ff3b1f]/35 bg-[#ff3b1f]/[0.05] px-4 py-6 text-center">
          <Flame className="h-5 w-5 text-[#ff3b1f]" />
          <p className="mt-2 max-w-full truncate text-sm font-medium text-[var(--text)]">
            {middleEllipsis(item.name, 30)}
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
            {formatBytes(item.size)} // LOCKED
          </p>
          <a
            href={dlUrl}
            download={item.name}
            className="mt-4 inline-flex h-11 sm:h-9 items-center gap-1.5 rounded-lg bg-[#ff3b1f] px-4 font-mono text-[11px] font-semibold uppercase tracking-wider text-white transition hover:opacity-95 active:scale-[0.98]"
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
        <div className="relative overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface-2)]">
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
            className="card-actions absolute right-2 top-2 flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-md border border-white/15 bg-black/70 text-white backdrop-blur-md transition hover:bg-black/90 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-2.5 flex items-baseline justify-between gap-2 px-0.5">
          <p title={item.name} className="truncate text-xs font-medium text-[var(--text)]">
            {middleEllipsis(item.name, 28)}
          </p>
          <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--text-subtle)]">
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
            transition={{ duration: 0.15 }}
            onClick={() => setLightbox(false)}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4 backdrop-blur-lg"
          >
            <div
              className="mb-3 flex w-full max-w-4xl items-center justify-between gap-3 text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="min-w-0">
                <p className="truncate font-mono text-xs font-medium">{item.name}</p>
                <p className="font-mono text-[11px] tabular-nums text-white/60">
                  {formatBytes(item.size)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={dlUrl}
                  download={item.name}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 font-mono text-[11px] uppercase tracking-wider text-white transition hover:bg-white/20"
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
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white transition hover:bg-[#ff3b1f] cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightbox(false)}
                  aria-label="Close lightbox"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-white/10 text-white transition hover:bg-white/20 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="relative rounded-xl border border-white/15 p-1"
            >
              <CornerBrackets tone="active" size={10} hoverBright={false} />
              <img
                src={inlineUrl}
                alt={item.name}
                className="max-h-[80dvh] max-w-full rounded-lg object-contain"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
