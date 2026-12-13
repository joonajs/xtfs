import { Download, Flame } from 'lucide-react';
import { formatBytes, getExtensionBadge, middleEllipsis } from '../../lib/format';
import type { RoomItem } from '../../lib/types';
import { BurnBadge } from '../BurnBadge';
import { CardMeta } from './CardMeta';
import { CardShell } from './CardShell';

export function FileCard({
  item,
  nowMs,
  onDelete,
}: {
  item: RoomItem;
  nowMs: number;
  onDelete: (id: string) => void;
}) {
  const { ext } = getExtensionBadge(item.name);
  const dlUrl = `/api/files/${encodeURIComponent(item.id)}?dl=1`;

  return (
    <CardShell itemId={item.id} burn={item.burn}>
      {item.burn && (
        <div className="mb-3">
          <BurnBadge />
        </div>
      )}

      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] font-mono text-[10px] font-bold tracking-wider text-[var(--text)]">
          {ext}
        </div>

        <div className="min-w-0 flex-1">
          <p title={item.name} className="truncate text-sm font-medium text-[var(--text)]">
            {middleEllipsis(item.name, 32)}
          </p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
            {formatBytes(item.size)}
          </p>
        </div>

        <a
          href={dlUrl}
          download={item.name}
          className={`inline-flex h-11 sm:h-9 shrink-0 items-center gap-1.5 rounded-lg px-3.5 font-mono text-[11px] font-semibold uppercase tracking-wider transition active:scale-[0.98] ${
            item.burn
              ? 'bg-[#ff3b1f] text-white hover:opacity-95'
              : 'btn-primary hover:opacity-90'
          }`}
        >
          {item.burn ? <Flame className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
          <span>{item.burn ? '1× Save' : 'Save'}</span>
        </a>
      </div>

      <CardMeta
        item={item}
        nowMs={nowMs}
        downloadHref={dlUrl}
        hideDownload={item.burn}
        onDelete={onDelete}
      />
    </CardShell>
  );
}
