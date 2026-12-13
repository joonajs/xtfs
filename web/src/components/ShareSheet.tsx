import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Share2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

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
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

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
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 1800);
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
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-sheet-title"
            initial={{ opacity: 0, scale: 0.97, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 4 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-1)] p-6 shadow-[var(--shadow-float)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="share-sheet-title"
                  className="text-sm font-medium text-[var(--text)]"
                >
                  Share room
                </h2>
                <p className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">{roomName}</p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close share sheet"
                className="flex h-8 w-8 items-center justify-center rounded-[3px] border border-[var(--border)] text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex justify-center">
              <div className="rounded-[3px] border border-[var(--border)] bg-white p-3 select-none">
                <img
                  src="/api/qr.svg"
                  alt="Room QR code"
                  draggable={false}
                  className="h-48 w-48 select-none"
                />
              </div>
            </div>

            <p className="mt-4 text-center text-xs text-[var(--text-muted)]">
              Scan on another device on the same Wi-Fi
            </p>

            <div className="mt-4 flex items-center gap-1.5 rounded-[3px] border border-[var(--border)] bg-[var(--surface-2)] p-1 pl-3">
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-[var(--text-muted)]">
                {shareUrl}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[3px] btn-accent px-3 text-xs font-medium transition active:scale-[0.98] cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>

            {canNativeShare && (
              <button
                type="button"
                onClick={() => void handleNativeShare()}
                className="mt-2.5 flex h-9 w-full items-center justify-center gap-2 rounded-[3px] border border-[var(--border-strong)] bg-[var(--surface-2)] text-xs font-medium text-[var(--text)] transition hover:bg-[var(--surface-3)] cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>More sharing options</span>
              </button>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
