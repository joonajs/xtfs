import { Download, Film, Flame, Music } from 'lucide-react';
import { formatBytes, middleEllipsis } from '../../lib/format';
import type { RoomItem } from '../../lib/types';
import { BurnBadge } from '../BurnBadge';
import { CardMeta } from './CardMeta';
import { CardShell } from './CardShell';

export function MediaCard({
  item,
  nowMs,
  onDelete,
}: {
  item: RoomItem;
  nowMs: number;
  onDelete: (id: string) => void;
}) {
  const isVideo = item.mime.startsWith('video/');
  const inlineUrl = `/api/files/${encodeURIComponent(item.id)}`;
  const dlUrl = `/api/files/${encodeURIComponent(item.id)}?dl=1`;

  if (item.burn) {
    return (
      <CardShell itemId={item.id} burn>
        <div className="mb-3">
          <BurnBadge label={isVideo ? '1× BURN VIDEO' : '1× BURN AUDIO'} />
        </div>
        <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-[#ff3b1f]/35 bg-[#ff3b1f]/[0.05] p-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Flame className="h-4 w-4 shrink-0 text-[#ff3b1f]" />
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
            className="inline-flex h-11 sm:h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#ff3b1f] px-3 font-mono text-[11px] font-semibold uppercase tracking-wider text-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Once</span>
          </a>
        </div>
        <CardMeta item={item} nowMs={nowMs} hideDownload onDelete={onDelete} />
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
          className="max-h-72 w-full rounded-lg border border-[var(--border)] bg-black"
        />
      ) : (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3">
          <div className="mb-2 flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <Music className="h-4 w-4 text-[var(--text)]" />
            <span className="truncate font-mono text-xs font-medium text-[var(--text)]">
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
        <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--text-subtle)]">
          {formatBytes(item.size)}
        </span>
      </div>

      <CardMeta item={item} nowMs={nowMs} downloadHref={dlUrl} onDelete={onDelete} />
    </CardShell>
  );
}
