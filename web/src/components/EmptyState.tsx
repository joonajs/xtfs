import { useState } from 'react';
import { motion } from 'motion/react';
import { AsciiRadar } from './AsciiRadar';

export function EmptyState({
  armed,
  peerCount,
  onPickFiles,
}: {
  armed: boolean;
  peerCount: number;
  onPickFiles: () => void;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <motion.div
      data-shatter
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className="mx-auto flex max-w-md flex-col items-center justify-center px-4 py-8 text-center sm:py-14"
    >
      <button
        type="button"
        onClick={onPickFiles}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        aria-label="Upload files"
        className="relative flex items-center justify-center rounded-full transition-transform duration-300 hover:scale-[1.02] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--border-strong)] cursor-pointer"
      >
        <AsciiRadar armed={armed} hovered={hovered} peerCount={peerCount} />
      </button>

      <h2 className="mt-2 text-lg font-medium tracking-[-0.02em] text-[var(--text)]">
        {armed ? 'Drop files to share once' : 'Drop files anywhere'}
      </h2>
      <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-[var(--text-muted)]">
        Paste from clipboard or click to browse. Everything disappears when the room closes.
      </p>
    </motion.div>
  );
}
