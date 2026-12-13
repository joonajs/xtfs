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

export function TtlRing({ expiresAt }: { expiresAt: number }) {
  const initialTotalRef = useRef<{ expiresAt: number; total: number }>({
    expiresAt,
    total: Math.max(1000, expiresAt - Date.now()),
  });

  if (initialTotalRef.current.expiresAt !== expiresAt) {
    initialTotalRef.current = {
      expiresAt,
      total: Math.max(1000, expiresAt - Date.now()),
    };
  }

  const [remaining, setRemaining] = useState(() => Math.max(0, expiresAt - Date.now()));

  useEffect(() => {
    const tick = () => setRemaining(Math.max(0, expiresAt - Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt]);

  const progress = Math.max(0, Math.min(1, remaining / initialTotalRef.current.total));
  const urgent = remaining <= 60_000;
  const r = 6;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - progress);

  return (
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
  );
}
