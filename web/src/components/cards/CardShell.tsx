import type { PointerEvent, ReactNode } from 'react';
import { CornerBrackets } from '../CornerBrackets';

export function CardShell({
  itemId,
  burn = false,
  className = 'p-4',
  children,
}: {
  itemId?: string;
  burn?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  const handlePointerLeave = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.style.setProperty('--mx', '-999px');
    e.currentTarget.style.setProperty('--my', '-999px');
  };

  return (
    <div
      data-shatter
      data-item-id={itemId}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`group relative rounded-[10px] card-surface card-spotlight ${className} ${
        burn ? 'border-[#ff3b1f]/30 hover:border-[#ff3b1f]/55' : ''
      }`}
    >
      <CornerBrackets tone={burn ? 'burn' : 'default'} size={6} />
      {children}
    </div>
  );
}
