import { Flame } from 'lucide-react';

export function BurnBadge({ label = 'One-time' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-[2px] border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--accent-text)]">
      <Flame className="h-3 w-3 shrink-0 text-[var(--accent)]" />
      <span>{label}</span>
    </span>
  );
}
