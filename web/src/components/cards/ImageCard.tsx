import { Copy, Download, Flame, ImageOff, Maximize2 } from 'lucide-react';
import { useState } from 'react';
import { formatBytes, middleEllipsis } from '../../lib/format';
import type { RoomItem } from '../../lib/types';
import { BurnBadge } from '../BurnBadge';
import { CardMeta } from './CardMeta';
import { CardShell } from './CardShell';

export function ImageCard({
  item,
  nowMs,
  readOnly = false,
  onDelete,
  onCopyImage,
  onOpenGallery,
}: {
  item: RoomItem;
  nowMs: number;
  readOnly?: boolean;
  onDelete: (id: string) => void;
  onCopyImage: (url: string) => void;
  onOpenGallery: (id: string) => void;
}) {
  const [imgState, setImgState] = useState<'loading' | 'loaded' | 'error'>('loading');
  const inlineUrl = `/api/files/${encodeURIComponent(item.id)}`;
  const dlUrl = `/api/files/${encodeURIComponent(item.id)}?dl=1`;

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
        <CardMeta
          item={item}
          nowMs={nowMs}
          hideDownload
          readOnly={readOnly}
          onDelete={onDelete}
        />
      </CardShell>
    );
  }

  return (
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
            onClick={() => onOpenGallery(item.id)}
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
          <div className="card-actions absolute right-2 top-2 flex items-center gap-1">
            <button
              type="button"
              onClick={() => onCopyImage(inlineUrl)}
              title="Copy image to clipboard"
              aria-label={`Copy ${item.name} to clipboard`}
              className="flex h-7 w-7 items-center justify-center rounded-[3px] bg-black/75 text-white backdrop-blur-sm transition hover:bg-black/95 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onOpenGallery(item.id)}
              title="Open full view"
              aria-label="Open full view"
              className="flex h-7 w-7 items-center justify-center rounded-[3px] bg-black/75 text-white backdrop-blur-sm transition hover:bg-black/95 cursor-pointer"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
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
        <CardMeta
          item={item}
          nowMs={nowMs}
          downloadHref={dlUrl}
          readOnly={readOnly}
          onDelete={onDelete}
        />
      </div>
    </CardShell>
  );
}
