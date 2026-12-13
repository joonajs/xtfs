import { Upload } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

export function DropOverlay({ visible }: { visible: boolean }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="flex h-full w-full flex-col items-center justify-center rounded-[28px] border-2 border-dashed border-[var(--accent-1)] bg-[var(--surface-1)]/70 shadow-[0_0_80px_-10px_rgba(124,92,255,0.4)]"
          >
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl accent-gradient text-white shadow-lg">
              <Upload className="h-7 w-7" />
            </div>
            <p className="mt-4 text-lg font-semibold tracking-tight text-[var(--text)]">
              Release to share
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Files stream straight to everyone in this room
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
