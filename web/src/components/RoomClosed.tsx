import { Flame } from 'lucide-react';
import { motion } from 'motion/react';

export function RoomClosed() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        className="w-full max-w-md rounded-[24px] card-surface p-8 text-center"
      >
        <motion.div
          initial={{ scale: 0.85, opacity: 0.6 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5 }}
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#ff5a3c]/30 bg-[#ff5a3c]/14 text-[#ff5a3c]"
        >
          <Flame className="h-6 w-6" />
        </motion.div>
        <h1 className="mt-5 text-xl font-semibold tracking-tight text-[var(--text)]">
          This room has been destroyed.
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
          Everything shared here is gone. Start a new room on the host machine whenever you need another drop.
        </p>
      </motion.div>
    </div>
  );
}
