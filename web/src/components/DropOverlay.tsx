import { Flame, Upload } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export function DropOverlay({ visible, burn }: { visible: boolean; burn: boolean }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-5 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.98, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.98, opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="flex h-full w-full flex-col items-center justify-center rounded-[4px] border border-dashed border-[var(--accent)] bg-[var(--surface-1)]/85"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-[3px] border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
              {burn ? <Flame className="h-5 w-5" /> : <Upload className="h-5 w-5" />}
            </div>
            <p className="mt-3.5 text-sm font-medium text-[var(--text)]">
              {burn ? 'Drop to share once' : 'Drop files or folders to upload'}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {burn
                ? 'Deleted immediately after the first download'
                : 'Files stream directly to connected devices'}
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
