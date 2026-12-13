import { Flame } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const HOLD_DURATION_MS = 1000;

export function EndRoomButton({
  onDestroyRoom,
  alwaysShowLabel = false,
  className = '',
}: {
  onDestroyRoom: () => Promise<boolean>;
  alwaysShowLabel?: boolean;
  className?: string;
}) {
  const [holdProgress, setHoldProgress] = useState(0);
  const [ending, setEnding] = useState(false);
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
    if (rafRef.current !== null || triggeredRef.current || ending) return;
    let start: number | null = null;

    const tick = (now: number) => {
      if (start === null) start = now;
      const p = Math.min(1, Math.max(0, (now - start) / HOLD_DURATION_MS));
      setHoldProgress(p);
      if (p >= 1) {
        triggeredRef.current = true;
        rafRef.current = null;
        setEnding(true);
        void onDestroyRoom().then((ok) => {
          if (!ok) {
            triggeredRef.current = false;
            setEnding(false);
            setHoldProgress(0);
          }
        });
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
    <button
      type="button"
      onPointerDown={startHold}
      onPointerUp={stopHold}
      onPointerLeave={stopHold}
      onPointerCancel={stopHold}
      onBlur={stopHold}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={stopHold}
      title="Hold to destroy room and wipe all files"
      aria-label="Hold to end room and wipe all files"
      className={`relative inline-flex select-none touch-none items-center justify-center gap-1.5 overflow-hidden rounded-[3px] border text-xs font-medium transition cursor-pointer ${
        holdProgress > 0
          ? 'border-[var(--accent)] text-white'
          : 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)] hover:border-[var(--accent)]'
      } ${className}`}
    >
      <span
        className="pointer-events-none absolute inset-y-0 left-0 bg-[var(--accent)] transition-none"
        style={{ width: `${holdProgress * 100}%` }}
        aria-hidden="true"
      />
      <Flame className="relative h-3.5 w-3.5 shrink-0" />
      <span className={`relative ${alwaysShowLabel ? 'inline' : 'hidden sm:inline'}`}>
        {ending ? 'Ending…' : holdProgress > 0 ? 'Hold…' : 'End room'}
      </span>
    </button>
  );
}
