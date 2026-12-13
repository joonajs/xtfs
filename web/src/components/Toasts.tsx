import { AnimatePresence, motion } from 'motion/react';
import { Flame, Check, Radio } from 'lucide-react';
import type { ToastMessage } from '../lib/types';

export function Toasts({ toasts }: { toasts: ToastMessage[] }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex flex-col items-center gap-2 px-4">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.96 }}
            transition={{ duration: 0.16 }}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] glass-surface px-3 py-1.5 font-mono text-[11px] font-medium text-[var(--text)] shadow-[var(--shadow-float)]"
          >
            {toast.tone === 'burn' ? (
              <Flame className="h-3.5 w-3.5 text-[#ff3b1f]" />
            ) : toast.tone === 'accent' ? (
              <Radio className="h-3.5 w-3.5 text-[var(--live)]" />
            ) : (
              <Check className="h-3.5 w-3.5 text-[var(--live)]" />
            )}
            <span>{toast.text}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
