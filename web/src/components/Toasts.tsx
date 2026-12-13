import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Check, Flame } from 'lucide-react';
import type { ToastMessage } from '../lib/types';

export function Toasts({
  toasts,
  rightOffsetPx = 0,
}: {
  toasts: ToastMessage[];
  rightOffsetPx?: number;
}) {
  return (
    <div
      aria-live="polite"
      style={rightOffsetPx > 0 ? { right: rightOffsetPx } : undefined}
      className={`pointer-events-none fixed left-0 z-40 flex flex-col items-center gap-2 px-4 ${
        rightOffsetPx > 0 ? 'bottom-6' : 'right-0 bottom-20 sm:bottom-24'
      }`}
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="inline-flex items-center gap-2 rounded-[3px] panel-surface px-3.5 py-1.5 text-xs font-medium text-[var(--text)] shadow-[var(--shadow-popover)]"
          >
            {toast.tone === 'burn' && <Flame className="h-3.5 w-3.5 text-[var(--accent)]" />}
            {toast.tone === 'error' && (
              <AlertCircle className="h-3.5 w-3.5 text-[var(--accent-text)]" />
            )}
            {(!toast.tone || toast.tone === 'default') && (
              <Check className="h-3.5 w-3.5 text-[var(--live)]" />
            )}
            <span>{toast.text}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
