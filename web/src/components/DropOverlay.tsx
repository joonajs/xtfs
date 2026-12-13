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
          transition={{ duration: 0.14 }}
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.97, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.98, opacity: 0 }}
            transition={{ duration: 0.16 }}
            className={`flex h-full w-full flex-col items-center justify-center rounded-2xl border border-dashed bg-[var(--surface-1)]/60 ${
              burn ? 'border-[#ff3b1f]/60' : 'border-[var(--border-strong)]'
            }`}
          >
            {burn ? (
              <Flame className="h-7 w-7 text-[#ff3b1f]" />
            ) : (
              <Upload className="h-7 w-7 text-[var(--text)]" />
            )}
            <p className="mt-4 text-base font-medium tracking-tight text-[var(--text)]">
              {burn ? 'Drop to share once' : 'Drop to share'}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Files stream directly to connected devices
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
