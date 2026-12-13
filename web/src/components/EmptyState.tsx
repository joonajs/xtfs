import { Upload, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';

export function EmptyState({ onPickFiles }: { onPickFiles: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      className="mx-auto flex max-w-md flex-col items-center justify-center px-4 py-16 text-center sm:py-24"
    >
      <button
        type="button"
        onClick={onPickFiles}
        aria-label="Upload files"
        className="group relative flex h-32 w-32 items-center justify-center rounded-full border border-dashed border-[var(--border-strong)] bg-[var(--surface-1)]/70 transition-all duration-300 hover:scale-[1.03] hover:border-[var(--accent-1)]/60 cursor-pointer"
      >
        <span
          className="absolute inset-2 rounded-full opacity-25 blur-xl transition-opacity duration-300 group-hover:opacity-50 accent-gradient"
          aria-hidden="true"
        />
        <motion.span
          animate={{ scale: [1, 1.06, 1], opacity: [0.45, 0.75, 0.45] }}
          transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-3 rounded-full border border-[var(--accent-1)]/30"
          aria-hidden="true"
        />
        <Upload className="relative h-8 w-8 text-[var(--text-muted)] transition-colors group-hover:text-[var(--text)]" />
      </button>

      <h2 className="mt-7 text-xl font-semibold tracking-tight text-[var(--text)] sm:text-2xl">
        Drop anything here
      </h2>
      <p className="mt-2 max-w-xs text-sm leading-relaxed text-[var(--text-muted)]">
        Files, photos, text, links — gone the moment this room closes.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        {['Drag & drop', 'Paste · ⌘/Ctrl+V', 'Click orb to upload'].map((hint) => (
          <span
            key={hint}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-1)] px-3 py-1 text-xs text-[var(--text-muted)]"
          >
            {hint === 'Drag & drop' && <Sparkles className="h-3 w-3 text-[var(--accent-2)]" />}
            <span>{hint}</span>
          </span>
        ))}
      </div>
    </motion.div>
  );
}
