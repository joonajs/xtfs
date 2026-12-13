import type { ReactNode } from 'react';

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
  return (
    <div
      data-shatter
      data-item-id={itemId}
      className={`group relative rounded-[4px] card-surface ${className} ${
        burn ? 'border-[var(--accent-border)] hover:border-[var(--accent)]' : ''
      }`}
    >
      {children}
    </div>
  );
}
