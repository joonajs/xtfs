import { Flame, QrCode } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { formatBytes } from '../lib/format';
import type { Peer, RoomInfo } from '../lib/types';
import { PeerStack } from './PeerStack';
import { ScrambleText } from './ScrambleText';
import { TtlRing } from './TtlRing';

const HOLD_DURATION_MS = 1100;

export function TopBar({
  room,
  peers,
  myPeerId,
  onOpenShare,
  onDestroyRoom,
}: {
  room: RoomInfo;
  peers: Peer[];
  myPeerId: string;
  onOpenShare: () => void;
  onDestroyRoom: () => void;
}) {
  const usageRatio = room.maxSize > 0 ? Math.min(1, room.usedBytes / room.maxSize) : 0;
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
      className="sticky top-0 z-30 border-b border-[var(--border)] glass-surface"
    >
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2.5 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--live)] opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--live)]" />
          </span>
          <span className="rounded border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-widest text-[var(--text-muted)]">
            XTFS
          </span>
          <span className="font-mono text-xs text-[var(--text-subtle)]">/</span>
          <h1 className="truncate font-mono text-xs font-semibold tracking-tight text-[var(--text)] sm:text-sm">
            <ScrambleText text={room.name} duration={360} />
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:block">
            <PeerStack peers={peers} myPeerId={myPeerId} />
          </div>

          {room.expiresAt !== null && <TtlRing expiresAt={room.expiresAt} />}

          <div
            title={`Storage used: ${formatBytes(room.usedBytes)} of ${formatBytes(room.maxSize)}`}
            className="hidden md:flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]"
          >
            <span className="h-1.5 w-10 overflow-hidden rounded-xs bg-[var(--surface-3)]">
              <span
                className="block h-full bg-[var(--text)] transition-all duration-300"
                style={{ width: `${Math.max(usageRatio > 0 ? 8 : 0, usageRatio * 100)}%` }}
              />
            </span>
            <span>
              {formatBytes(room.usedBytes)} / {formatBytes(room.maxSize)}
            </span>
          </div>

          <button
            type="button"
            onClick={onOpenShare}
            className="inline-flex h-11 sm:h-8 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 text-xs font-medium text-[var(--text)] transition hover:bg-[var(--surface-3)] active:scale-[0.98] cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span className="font-mono text-[11px] uppercase tracking-wider">Share</span>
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
            title="Hold 1.1s to destroy room and wipe all files"
            aria-label="Hold to destroy room"
            className={`relative inline-flex h-11 min-w-[44px] sm:min-w-0 sm:h-8 select-none items-center justify-center gap-1.5 overflow-hidden rounded-lg border px-2.5 font-mono text-[11px] font-medium uppercase tracking-wider transition cursor-pointer ${
              holdProgress > 0
                ? 'border-[#ff3b1f] text-white'
                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:border-[#ff3b1f]/50 hover:text-[#ff5a42]'
            }`}
          >
            <span
              className="pointer-events-none absolute inset-y-0 left-0 bg-[#ff3b1f] transition-none"
              style={{ width: `${holdProgress * 100}%` }}
              aria-hidden="true"
            />
            <Flame className="relative h-3.5 w-3.5" />
            <span className="relative hidden sm:inline">
              {holdProgress > 0 ? 'Arming…' : 'Destroy'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
