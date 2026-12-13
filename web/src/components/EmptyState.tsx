import { useState } from 'react';
import { motion } from 'motion/react';
import { AsciiRadar } from './AsciiRadar';
import { CornerBrackets } from './CornerBrackets';
import { ScrambleText } from './ScrambleText';

export function EmptyState({
  armed,
  onPickFiles,
}: {
  armed: boolean;
  onPickFiles: () => void;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <motion.div
      data-shatter
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: 'easeOut' }}
      className="mx-auto flex max-w-md flex-col items-center justify-center px-4 py-12 text-center sm:py-20"
    >
      <button
        type="button"
        onClick={onPickFiles}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        aria-label="Upload files"
        className={`group relative flex h-[236px] w-[236px] items-center justify-center rounded-xl border bg-[var(--surface-1)]/60 transition-colors duration-200 cursor-pointer ${
          armed
            ? 'border-[#ff3b1f]/45'
            : 'border-[var(--border)] hover:border-[var(--border-strong)]'
        }`}
      >
        <CornerBrackets tone={armed ? 'burn' : hovered ? 'active' : 'default'} size={8} />
        <AsciiRadar armed={armed} hovered={hovered} />
        <span className="pointer-events-none absolute bottom-2.5 right-3 font-mono text-[9px] uppercase tracking-widest text-[var(--text-subtle)]">
          {armed ? '1× BURN ARMED' : 'RX // IDLE'}
        </span>
      </button>

      <h2 className="mt-7 font-mono text-sm font-semibold uppercase tracking-[0.18em] text-[var(--text)] sm:text-base">
        <ScrambleText text="DROP CHANNEL READY" duration={420} />
      </h2>
      <p className="mt-2 max-w-xs text-xs leading-relaxed text-[var(--text-muted)]">
        Stream files, photos, snippets, or links across your LAN. Everything zeroes out when the room closes.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        {[
          { key: 'DRAG', label: 'drop files' },
          { key: '⌘/CTRL+V', label: 'paste' },
          { key: 'CLICK', label: 'browse' },
        ].map((item) => (
          <span
            key={item.key}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-1)] px-2.5 py-1 text-[11px] text-[var(--text-muted)]"
          >
            <kbd className="font-mono text-[10px] font-semibold text-[var(--text)]">
              {item.key}
            </kbd>
            <span className="text-[var(--text-subtle)]">{item.label}</span>
          </span>
        ))}
      </div>
    </motion.div>
  );
}
