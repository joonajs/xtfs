import { Flame } from 'lucide-react';

export function BurnBadge({ label = 'Burn after read' }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#ff5a3c]/30 bg-[#ff5a3c]/12 px-2 py-0.5 text-[11px] font-medium text-[#ff7359]">
      <Flame className="h-3 w-3" />
      <span>{label}</span>
    </span>
  );
}
