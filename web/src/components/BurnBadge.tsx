import { Flame } from 'lucide-react';

export function BurnBadge({ label = '1× BURN' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-[#ff3b1f]/40 bg-[#ff3b1f]/12 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#ff5a42]">
      <Flame className="h-3 w-3" />
      <span>{label}</span>
    </span>
  );
}
