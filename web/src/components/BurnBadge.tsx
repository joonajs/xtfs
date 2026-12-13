import { Flame } from 'lucide-react';

export function BurnBadge({ label = 'One-time' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#ff6a33]">
      <Flame className="h-3.5 w-3.5 text-[var(--accent)]" />
      <span>{label}</span>
    </span>
  );
}
