import { useEffect, useState } from 'react';
import { Check, Copy, Share2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CornerBrackets } from './CornerBrackets';
import { ScrambleText } from './ScrambleText';

export function ShareSheet({
  open,
  roomName,
  onClose,
  onCopyLink,
}: {
  open: boolean;
  roomName: string;
  onClose: () => void;
  onCopyLink: (url: string) => void;
}) {
  const [shareUrl, setShareUrl] = useState<string>(() => window.location.href);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setShareUrl(window.location.href);
    fetch('/api/share-url', { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { url?: string } | null) => {
        if (data?.url) setShareUrl(data.url);
      })
      .catch(() => {
        // fallback
      });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleCopy = () => {
    onCopyLink(shareUrl);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const canNativeShare = typeof navigator.share === 'function';

  const handleNativeShare = async () => {
    try {
      await navigator.share({
        title: `xtfs · ${roomName}`,
        text: 'Join my temporary drop room',
        url: shareUrl,
      });
    } catch {
      // cancelled
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-sheet-title"
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-xl border border-[var(--border-strong)] bg-[var(--surface-1)] p-6 shadow-[var(--shadow-float)]"
          >
            <CornerBrackets tone="active" size={8} hoverBright={false} />

            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-[var(--text-muted)]">
                  // PAIR DEVICE
                </p>
                <h2
                  id="share-sheet-title"
                  className="mt-1 font-mono text-base font-semibold tracking-tight text-[var(--text)]"
                >
                  <ScrambleText text={roomName} duration={260} />
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close share sheet"
                className="flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text-muted)] transition hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex justify-center">
              <div className="rounded-xl border border-black/10 bg-white p-3.5 shadow-inner">
                <img
                  src="/api/qr.svg"
                  alt="Room QR code"
                  className="h-48 w-48 select-none"
                />
              </div>
            </div>

            <p className="mt-4 text-center font-mono text-[11px] text-[var(--text-muted)]">
              SCAN ON SAME LAN TO LINK PEER
            </p>

            <div className="mt-4 flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-1.5 pl-3">
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-[var(--text-muted)]">
                {shareUrl}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex h-10 sm:h-8 shrink-0 items-center gap-1.5 rounded-md btn-primary px-3 font-mono text-[11px] font-semibold uppercase tracking-wider transition hover:opacity-90 active:scale-[0.98] cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            {canNativeShare && (
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="mt-2.5 flex h-11 sm:h-9 w-full items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] font-mono text-[11px] uppercase tracking-wider text-[var(--text)] transition hover:bg-[var(--surface-3)] cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>System share</span>
              </button>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
