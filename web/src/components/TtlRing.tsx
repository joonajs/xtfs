import { Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  if (totalSec < 60) return `${totalSec}s`;
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  if (min < 60) return sec === 0 ? `${min}m` : `${min}m ${sec}s`;
  const hr = Math.floor(min / 60);
  const remMin = min % 60;
  return remMin === 0 ? `${hr}h` : `${hr}h ${remMin}m`;
}

export function TtlRing({
  expiresAt,
  ttlMs,
  clockOffsetMs,
  canExtend = false,
  onExtend,
}: {
  expiresAt: number;
  ttlMs: number | null;
  clockOffsetMs: number;
  canExtend?: boolean;
  onExtend?: () => Promise<void> | void;
}) {
  const [extending, setExtending] = useState(false);

  const computeRemaining = () => Math.max(0, expiresAt - (Date.now() + clockOffsetMs));
  const fallbackTotalRef = useRef<number>(Math.max(1000, computeRemaining()));

  const [remaining, setRemaining] = useState<number>(computeRemaining);

  useEffect(() => {
    const tick = () => setRemaining(Math.max(0, expiresAt - (Date.now() + clockOffsetMs)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt, clockOffsetMs]);

  const totalMs = Math.max(1000, ttlMs ?? fallbackTotalRef.current);
  const progress = Math.max(0, Math.min(1, remaining / totalMs));
  const urgent = remaining <= 60_000;
  const r = 6;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - progress);

  const handleExtend = async () => {
    if (!onExtend || extending) return;
    setExtending(true);
    try {
      await onExtend();
    } finally {
      setExtending(false);
    }
  };

  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        title="Time until room self-destructs"
        className={`inline-flex items-center gap-1.5 font-mono text-xs tabular-nums ${
          urgent ? 'text-[var(--accent-text)]' : 'text-[var(--text-muted)]'
        }`}
      >
        <svg className="h-3.5 w-3.5 -rotate-90 shrink-0" viewBox="0 0 16 16" aria-hidden="true">
          <circle
            cx="8"
            cy="8"
            r={r}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.22"
            strokeWidth="1.75"
          />
          <circle
            cx="8"
            cy="8"
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <span>{formatCountdown(remaining)}</span>
      </span>

      {canExtend && onExtend && (
        <button
          type="button"
          disabled={extending}
          onClick={() => void handleExtend()}
          title="Extend room TTL by 15 minutes"
          aria-label="Extend room TTL by 15 minutes"
          className="inline-flex h-5 items-center gap-0.5 rounded-[2px] border border-[var(--border)] bg-[var(--surface-1)] px-1 font-mono text-[10px] text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)] cursor-pointer disabled:opacity-50"
        >
          <Plus className="h-2.5 w-2.5" />
          <span>15m</span>
        </button>
      )}
    </span>
  );
}
