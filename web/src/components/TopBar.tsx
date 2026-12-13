import { Flame, QrCode } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatBytes } from '../lib/format';
import type { Peer, RoomInfo } from '../lib/types';
import { TtlRing } from './TtlRing';
import { XtempsLogo, XtempsMark } from './XtempsLogo';

const HOLD_DURATION_MS = 1100;

export function TopBar({
  room,
  peers,
  onOpenShare,
  onDestroyRoom,
}: {
  room: RoomInfo;
  peers: Peer[];
  myPeerId: string;
  onOpenShare: () => void;
  onDestroyRoom: () => void;
}) {
  const [holdProgress, setHoldProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const triggeredRef = useRef(false);

  const stopHold = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (!triggeredRef.current) {
      setHoldProgress(0);
    }
  };

  const startHold = () => {
    if (rafRef.current !== null || triggeredRef.current) return;
    let start: number | null = null;

    const tick = (now: number) => {
      if (start === null) start = now;
      const p = Math.min(1, Math.max(0, (now - start) / HOLD_DURATION_MS));
      setHoldProgress(p);
      if (p >= 1) {
        triggeredRef.current = true;
        rafRef.current = null;
        onDestroyRoom();
        return;
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <header
      data-shatter
      className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/80 backdrop-blur-md"
    >
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <XtempsLogo className="hidden h-[14px] w-auto shrink-0 text-[var(--text)] sm:block" />
          <XtempsMark className="h-[18px] w-[18px] shrink-0 text-[var(--text)] sm:hidden" />
          <h1 className="truncate text-sm font-normal text-[var(--text-muted)]">
            {room.name}
          </h1>
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
          <div className="hidden md:flex items-center gap-2.5 pr-2 text-xs text-[var(--text-subtle)] tabular-nums">
            <span>
              {peers.length} {peers.length === 1 ? 'device' : 'devices'}
            </span>
            {room.expiresAt !== null && (
              <>
                <span aria-hidden="true">·</span>
                <TtlRing expiresAt={room.expiresAt} />
              </>
            )}
            <span aria-hidden="true">·</span>
            <span title={`Storage used: ${formatBytes(room.usedBytes)} of ${formatBytes(room.maxSize)}`}>
              {formatBytes(room.usedBytes)} / {formatBytes(room.maxSize)}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenShare}
            className="inline-flex h-11 sm:h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] active:scale-[0.98] cursor-pointer"
          >
            <QrCode className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span>Share</span>
          </button>

          <button
            type="button"
            onPointerDown={startHold}
            onPointerUp={stopHold}
            onPointerLeave={stopHold}
            onPointerCancel={stopHold}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                e.preventDefault();
                startHold();
              }
            }}
            onKeyUp={stopHold}
            title="Hold to destroy room and wipe all files"
            aria-label="Hold to destroy room"
            className={`relative inline-flex h-11 min-w-[44px] sm:min-w-0 sm:h-8 select-none items-center justify-center gap-1.5 overflow-hidden rounded-lg px-3 text-xs font-medium transition cursor-pointer ${
              holdProgress > 0
                ? 'text-white'
                : 'text-[var(--text-subtle)] hover:bg-[#ff3b1f]/10 hover:text-[#ff5a42]'
            }`}
          >
            <span
              className="pointer-events-none absolute inset-y-0 left-0 bg-[#ff3b1f] transition-none"
              style={{ width: `${holdProgress * 100}%` }}
              aria-hidden="true"
            />
            <Flame className="relative h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span className="relative hidden sm:inline">
              {holdProgress > 0 ? 'Ending…' : 'End'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
