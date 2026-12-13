import { Flame, Lock, Upload } from 'lucide-react';
import { motion } from 'motion/react';

function isApplePlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /mac|iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function EmptyState({
  armed,
  readOnly = false,
  onHoverChange,
  onPickFiles,
  onToggleBurn,
}: {
  armed: boolean;
  readOnly?: boolean;
  onHoverChange: (hovered: boolean) => void;
  onPickFiles: () => void;
  onToggleBurn?: () => void;
}) {
  const pasteShortcut = isApplePlatform() ? '⌘V' : 'Ctrl+V';

  return (
    <motion.div
      data-shatter
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: 'easeOut' }}
      className="mx-auto flex max-w-md flex-col items-center justify-center px-4 py-5 text-center sm:py-9"
    >
      {/* Interactive radar hit target aligned with AsciiStageCanvas */}
      {readOnly ? (
        <div
          id="radar-anchor"
          aria-hidden="true"
          className="h-[240px] w-[240px] rounded-full sm:h-[290px] sm:w-[290px]"
        />
      ) : (
        <button
          id="radar-anchor"
          type="button"
          onClick={onPickFiles}
          onMouseEnter={() => onHoverChange(true)}
          onMouseLeave={() => onHoverChange(false)}
          aria-label="Upload files"
          className="h-[240px] w-[240px] rounded-full focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] sm:h-[290px] sm:w-[290px] cursor-pointer"
        />
      )}

      <h2 className="mt-2 text-lg font-medium tracking-[-0.02em] text-[var(--text)]">
        {readOnly
          ? 'Read-only room'
          : armed
            ? 'Drop files to share once'
            : 'Drop files or folders anywhere'}
      </h2>
      <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-[var(--text-muted)]">
        {readOnly
          ? 'Waiting for the host to share items. New files and notes will appear here live.'
          : armed
            ? 'One-time mode is active. Files are wiped immediately after first download.'
            : 'Paste from clipboard or choose files below. Everything disappears when the room closes.'}
      </p>

      {readOnly ? (
        <div className="mt-5 inline-flex items-center gap-1.5 rounded-[3px] border border-[var(--border)] bg-[var(--surface-1)]/80 px-3 py-1.5 font-mono text-[11px] text-[var(--text-muted)]">
          <Lock className="h-3.5 w-3.5" />
          <span>Uploads disabled by host</span>
        </div>
      ) : (
        <div className="mt-5 flex items-center gap-2.5">
          <button
            type="button"
            onClick={onPickFiles}
            onMouseEnter={() => onHoverChange(true)}
            onMouseLeave={() => onHoverChange(false)}
            className={`inline-flex h-9 items-center gap-2 rounded-[3px] border px-4 text-xs font-medium transition active:scale-[0.98] cursor-pointer ${
              armed
                ? 'border-[var(--accent)] bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
                : 'border-[var(--border-strong)] bg-[var(--surface-1)]/92 text-[var(--text)] hover:border-[var(--accent)]/60 hover:bg-[var(--surface-2)]'
            }`}
          >
            {armed ? (
              <Flame className="h-3.5 w-3.5" />
            ) : (
              <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
            )}
            <span>{armed ? 'Choose one-time file' : 'Choose files'}</span>
          </button>

          {onToggleBurn && (
            <button
              type="button"
              onClick={onToggleBurn}
              aria-pressed={armed}
              title={armed ? 'Burn after read is on' : 'Toggle burn after read'}
              aria-label="Toggle burn after read"
              className={`inline-flex h-9 items-center justify-center gap-1 rounded-[3px] border px-2.5 text-xs font-medium transition active:scale-[0.97] cursor-pointer ${
                armed
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'border-[var(--border-strong)] bg-[var(--surface-1)]/92 text-[var(--text-muted)] hover:text-[var(--text)]'
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              <span className="font-mono text-[11px]">1×</span>
            </button>
          )}

          <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[var(--text-subtle)]">
            <kbd className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-1)]/80 px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
              {pasteShortcut}
            </kbd>
            <span>to paste</span>
          </span>
        </div>
      )}
    </motion.div>
  );
}
