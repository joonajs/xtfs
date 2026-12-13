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
  const initialTotalRef = useRef<number>(Math.max(1000, expiresAt - Date.now()));
  const [remaining, setRemaining] = useState(() => Math.max(0, expiresAt - Date.now()));

  useEffect(() => {
    const tick = () => setRemaining(Math.max(0, expiresAt - Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [expiresAt]);

  const progress = Math.max(0, Math.min(1, remaining / initialTotalRef.current));
  const urgent = remaining <= 60_000;
  const r = 6.5;
  const circumference = 2 * Math.PI * r;
  const dashOffset = circumference * (1 - progress);

  return (
    <div
      title="Time until room self-destructs"
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 font-mono text-[11px] font-medium tabular-nums transition-colors ${
        urgent
          ? 'border-[#ff3b1f]/45 bg-[#ff3b1f]/12 text-[#ff5a42]'
          : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)]'
      }`}
    >
      <svg className="h-3.5 w-3.5 -rotate-90" viewBox="0 0 18 18" aria-hidden="true">
        <circle
          cx="9"
          cy="9"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.2"
          strokeWidth="2"
        />
        <circle
          cx="9"
          cy="9"
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
        />
      </svg>
      <span>{formatCountdown(remaining)}</span>
    </div>
  );
}
