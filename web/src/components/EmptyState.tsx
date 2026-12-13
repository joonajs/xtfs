import { Upload } from 'lucide-react';
import { motion } from 'motion/react';

export function EmptyState({
  armed,
  onHoverChange,
  onPickFiles,
}: {
  armed: boolean;
  onHoverChange: (hovered: boolean) => void;
  onPickFiles: () => void;
}) {
  return (
    <motion.div
      data-shatter
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: 'easeOut' }}
      className="mx-auto flex max-w-md flex-col items-center justify-center px-4 py-6 text-center sm:py-10"
    >
      {/* Transparent interactive target centered over AsciiStageCanvas radar */}
      <button
        id="radar-anchor"
        type="button"
        onClick={onPickFiles}
        onMouseEnter={() => onHoverChange(true)}
        onMouseLeave={() => onHoverChange(false)}
        aria-label="Upload files"
        className="h-[250px] w-[250px] rounded-full focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] sm:h-[300px] sm:w-[300px] cursor-pointer"
      />

      <h2 className="mt-2 text-lg font-medium tracking-[-0.02em] text-[var(--text)]">
        {armed ? 'Drop files to share once' : 'Drop files anywhere'}
      </h2>
      <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-[var(--text-muted)]">
        Paste from clipboard or choose files below. Everything disappears when the room closes.
      </p>

      <button
        type="button"
        onClick={onPickFiles}
        onMouseEnter={() => onHoverChange(true)}
        onMouseLeave={() => onHoverChange(false)}
        className="mt-5 inline-flex h-11 sm:h-9 items-center gap-2 rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-1)]/90 px-4 text-xs font-medium text-[var(--text)] transition hover:border-[var(--accent)]/60 hover:bg-[var(--surface-2)] active:scale-[0.98] cursor-pointer"
      >
        <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
        <span>{armed ? 'Choose one-time file' : 'Choose files'}</span>
      </button>
    </motion.div>
  );
}
