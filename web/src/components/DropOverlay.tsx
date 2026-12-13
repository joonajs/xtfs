import { Flame, Upload } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CornerBrackets } from './CornerBrackets';

export function DropOverlay({ visible, burn }: { visible: boolean; burn: boolean }) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-5 backdrop-blur-md"
        >
          <motion.div
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.97, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className={`relative flex h-full w-full flex-col items-center justify-center rounded-xl border bg-[var(--surface-1)]/80 ${
              burn ? 'border-[#ff3b1f]/60' : 'border-[var(--border-strong)]'
            }`}
          >
            <CornerBrackets tone={burn ? 'burn' : 'live'} size={14} hoverBright={false} />
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-xl border ${
                burn
                  ? 'border-[#ff3b1f]/50 bg-[#ff3b1f]/15 text-[#ff3b1f]'
                  : 'border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)]'
              }`}
            >
              {burn ? <Flame className="h-6 w-6" /> : <Upload className="h-6 w-6" />}
            </div>
            <p className="mt-4 font-mono text-sm font-semibold uppercase tracking-[0.2em] text-[var(--text)]">
              {burn ? 'ARMED // RELEASE TO BURN' : 'RELEASE TO TRANSMIT'}
            </p>
            <p className="mt-1.5 font-mono text-[11px] text-[var(--text-muted)]">
              DIRECT STREAM TO ALL CONNECTED PEERS
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
