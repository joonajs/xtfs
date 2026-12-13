import { QrCode } from 'lucide-react';
import { formatBytes } from '../lib/format';
import type { Peer, RoomInfo } from '../lib/types';
import { PeerStack } from './PeerStack';
import { TtlRing } from './TtlRing';

export function TopBar({
  room,
  peers,
  myPeerId,
  onOpenShare,
}: {
  room: RoomInfo;
  peers: Peer[];
  myPeerId: string;
  onOpenShare: () => void;
}) {
  const usageRatio = room.maxSize > 0 ? Math.min(1, room.usedBytes / room.maxSize) : 0;

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border)] glass-surface">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--live)] opacity-55" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[var(--live)]" />
          </span>
          <span className="text-xs font-medium tracking-wide text-[var(--text-muted)]">xtfs</span>
          <span className="text-[var(--text-subtle)]">/</span>
          <h1 className="truncate text-sm font-semibold tracking-tight text-[var(--text)] sm:text-[15px]">
            {room.name}
          </h1>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <div className="hidden sm:block">
            <PeerStack peers={peers} myPeerId={myPeerId} />
          </div>

          {room.expiresAt !== null && <TtlRing expiresAt={room.expiresAt} />}

          <div
            title={`Storage used: ${formatBytes(room.usedBytes)} of ${formatBytes(room.maxSize)}`}
            className="hidden md:flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 text-xs tabular-nums text-[var(--text-muted)]"
          >
            <span className="h-1.5 w-10 overflow-hidden rounded-full bg-[var(--surface-3)]">
              <span
                className="block h-full rounded-full accent-gradient transition-all duration-300"
                style={{ width: `${Math.max(usageRatio > 0 ? 6 : 0, usageRatio * 100)}%` }}
              />
            </span>
            <span>
              {formatBytes(room.usedBytes)} / {formatBytes(room.maxSize)}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenShare}
            className="inline-flex h-11 sm:h-9 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] px-3.5 sm:px-3 text-xs font-medium text-[var(--text)] transition hover:border-[var(--accent-1)]/50 hover:bg-[var(--surface-3)] active:scale-[0.98] cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5 text-[var(--accent-2)]" />
            <span>Share</span>
          </button>
        </div>
      </div>
    </header>
  );
}
