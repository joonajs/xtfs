import { Download, Flame } from 'lucide-react';
import { formatBytes, getExtensionBadge, middleEllipsis } from '../../lib/format';
import type { RoomItem } from '../../lib/types';
import { BurnBadge } from '../BurnBadge';
import { CardMeta } from './CardMeta';

export function FileCard({
  item,
  nowMs,
  onDelete,
}: {
  item: RoomItem;
  nowMs: number;
  onDelete: (id: string) => void;
}) {
  const { ext, palette } = getExtensionBadge(item.name);
  const dlUrl = `/api/files/${encodeURIComponent(item.id)}?dl=1`;

  return (
    <div className="group rounded-[18px] card-surface p-4">
      {item.burn && (
        <div className="mb-3">
          <BurnBadge />
        </div>
      )}

      <div className="flex items-center gap-3.5">
        <div
          style={{
            backgroundColor: palette.bg,
            color: palette.fg,
            borderColor: palette.border,
          }}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border font-mono text-[11px] font-bold tracking-wider"
        >
          {ext}
        </div>

        <div className="min-w-0 flex-1">
          <p title={item.name} className="truncate text-sm font-medium text-[var(--text)]">
            {middleEllipsis(item.name, 34)}
          </p>
          <p className="mt-0.5 text-xs tabular-nums text-[var(--text-muted)]">
            {formatBytes(item.size)}
          </p>
        </div>

        <a
          href={dlUrl}
          download={item.name}
          className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium transition active:scale-[0.98] ${
            item.burn
              ? 'border border-[#ff5a3c]/40 bg-[#ff5a3c]/15 text-[#ff7359] hover:bg-[#ff5a3c]/25'
              : 'border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)] hover:bg-[var(--surface-3)]'
          }`}
        >
          {item.burn ? <Flame className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
          <span>{item.burn ? 'Download once' : 'Save'}</span>
        </a>
      </div>

      <CardMeta
        item={item}
        nowMs={nowMs}
        downloadHref={dlUrl}
        hideDownload={item.burn}
        onDelete={onDelete}
      />
    </div>
  );
}
