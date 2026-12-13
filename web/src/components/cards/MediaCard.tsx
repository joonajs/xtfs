import { Download, Film, Flame, Music } from 'lucide-react';
import { formatBytes, middleEllipsis } from '../../lib/format';
import type { RoomItem } from '../../lib/types';
import { BurnBadge } from '../BurnBadge';
import { CardMeta } from './CardMeta';
import { CardShell } from './CardShell';

export function MediaCard({
  item,
  nowMs,
  readOnly = false,
  onDelete,
}: {
  item: RoomItem;
  nowMs: number;
  readOnly?: boolean;
  onDelete: (id: string) => void;
}) {
  const isVideo = item.mime.startsWith('video/');
  const inlineUrl = `/api/files/${encodeURIComponent(item.id)}`;
  const dlUrl = `/api/files/${encodeURIComponent(item.id)}?dl=1`;

  if (item.burn) {
    return (
      <CardShell itemId={item.id} burn>
        <div className="mb-3">
          <BurnBadge label={isVideo ? 'One-time video' : 'One-time audio'} />
        </div>
        <div className="flex items-center justify-between gap-3 rounded-[3px] border border-dashed border-[var(--accent-border)] bg-[var(--surface-2)]/70 p-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Flame className="h-4 w-4 shrink-0 text-[var(--accent)]" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[var(--text)]">
                {middleEllipsis(item.name, 26)}
              </p>
              <p className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {formatBytes(item.size)}
              </p>
            </div>
          </div>
          <a
            href={dlUrl}
            download={item.name}
            draggable={false}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[3px] btn-accent px-3 text-xs font-medium transition active:scale-[0.98]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Save once</span>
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
    <CardShell itemId={item.id} className="p-3.5">
      {isVideo ? (
        <video
          src={inlineUrl}
          controls
          preload="metadata"
          className="max-h-64 w-full rounded-[3px] bg-black"
        />
      ) : (
        <div className="rounded-[3px] border border-[var(--border)] bg-[var(--surface-2)] p-3">
          <div className="mb-2 flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <Music className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
            <span className="truncate font-medium text-[var(--text)]">
              {middleEllipsis(item.name, 30)}
            </span>
          </div>
          <audio src={inlineUrl} controls preload="metadata" className="h-9 w-full" />
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2 px-0.5">
        <div className="flex min-w-0 items-center gap-1.5">
          {isVideo && <Film className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />}
          <p title={item.name} className="truncate text-xs font-medium text-[var(--text)]">
            {middleEllipsis(item.name, 28)}
          </p>
        </div>
        <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-subtle)]">
          {formatBytes(item.size)}
        </span>
      </div>

      <CardMeta
        item={item}
        nowMs={nowMs}
        downloadHref={dlUrl}
        readOnly={readOnly}
        onDelete={onDelete}
      />
    </CardShell>
  );
}
