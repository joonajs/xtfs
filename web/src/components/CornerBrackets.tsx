export function CornerBrackets({
  tone = 'default',
  size = 6,
  hoverBright = true,
}: {
  tone?: 'default' | 'burn' | 'live' | 'active';
  size?: number;
  hoverBright?: boolean;
}) {
  const colorClass =
    tone === 'burn'
      ? 'border-[#ff3b1f]/65'
      : tone === 'live'
        ? 'border-[#22f2a8]/65'
        : tone === 'active'
          ? 'border-[var(--text)]/55'
          : hoverBright
            ? 'border-[var(--text-subtle)]/45 group-hover:border-[var(--text)]/45'
            : 'border-[var(--text-subtle)]/45';

  const dim = `${size}px`;

  return (
    <span className="pointer-events-none absolute inset-0" aria-hidden="true">
      <span
        style={{ width: dim, height: dim }}
        className={`absolute left-0 top-0 border-l border-t transition-colors duration-150 ${colorClass}`}
      />
      <span
        style={{ width: dim, height: dim }}
        className={`absolute right-0 top-0 border-r border-t transition-colors duration-150 ${colorClass}`}
      />
      <span
        style={{ width: dim, height: dim }}
        className={`absolute bottom-0 left-0 border-b border-l transition-colors duration-150 ${colorClass}`}
      />
      <span
        style={{ width: dim, height: dim }}
        className={`absolute bottom-0 right-0 border-b border-r transition-colors duration-150 ${colorClass}`}
      />
    </span>
  );
}
