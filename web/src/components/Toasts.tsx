import { AnimatePresence, motion } from 'motion/react';
import { Flame, Sparkles, Check } from 'lucide-react';
import type { ToastMessage } from '../lib/types';

export function Toasts({ toasts }: { toasts: ToastMessage[] }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-40 flex flex-col items-center gap-2 px-4">
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 10, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
            className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] glass-surface px-3.5 py-1.5 text-xs font-medium text-[var(--text)] shadow-[var(--shadow-float)]"
          >
            {toast.tone === 'burn' ? (
              <Flame className="h-3.5 w-3.5 text-[#ff5a3c]" />
            ) : toast.tone === 'accent' ? (
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-2)]" />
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
