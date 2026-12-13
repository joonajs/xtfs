import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { Lock, ShieldAlert } from 'lucide-react';
import { motion } from 'motion/react';
import { ApiError } from '../lib/api';
import { CornerBrackets } from './CornerBrackets';
import { ScrambleText } from './ScrambleText';

export function PinGate({
  pinEnabled,
  onSubmitPin,
}: {
  pinEnabled: boolean;
  onSubmitPin: (pin: string) => Promise<void>;
}) {
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  if (!pinEnabled) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative w-full max-w-sm rounded-xl card-surface p-7 text-center"
        >
          <CornerBrackets tone="active" size={8} hoverBright={false} />
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text-muted)]">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="mt-4 font-mono text-sm font-semibold uppercase tracking-[0.16em]">
            <ScrambleText text="PRIVATE CHANNEL" duration={320} />
          </h1>
          <p className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
            Scan the host&apos;s QR code or open the full invite link with its room key to join.
          </p>
        </motion.div>
      </div>
    );
  }

  const submitCode = async (code: string) => {
    if (submitting || code.length !== 6) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmitPin(code);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Incorrect PIN';
      setError(msg);
      setShakeKey((k) => k + 1);
      setDigits(['', '', '', '', '', '']);
      window.setTimeout(() => inputRefs.current[0]?.focus(), 40);
    } finally {
      setSubmitting(false);
    }
  };

  const handleChange = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    const next = [...digits];
    for (let i = 0; i < clean.length && index + i < 6; i++) {
      next[index + i] = clean[i]!;
    }
    setDigits(next);
    setError(null);

    const nextIdx = Math.min(5, index + clean.length);
    inputRefs.current[nextIdx]?.focus();

    const joined = next.join('');
    if (joined.length === 6 && next.every((d) => d !== '')) {
      void submitCode(joined);
    }
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i]!;
    }
    setDigits(next);
    if (pasted.length === 6) {
      void submitCode(pasted);
    } else {
      inputRefs.current[pasted.length]?.focus();
    }
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative w-full max-w-sm rounded-xl card-surface p-7 text-center"
      >
        <CornerBrackets tone="active" size={8} hoverBright={false} />
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg btn-primary">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="mt-4 font-mono text-sm font-semibold uppercase tracking-[0.16em]">
          <ScrambleText text="ACCESS KEY REQUIRED" duration={340} />
        </h1>
        <p className="mt-1.5 text-xs text-[var(--text-muted)]">
          Enter the 6-digit PIN printed in the host terminal.
        </p>

        <motion.div
          key={shakeKey}
          animate={shakeKey > 0 ? { x: [0, -8, 8, -5, 5, 0] } : undefined}
          transition={{ duration: 0.32 }}
          className="mt-6 flex justify-center gap-2"
        >
          {digits.map((digit, i) => (
            <input
              key={i}
              ref={(el) => {
                inputRefs.current[i] = el;
              }}
              type="text"
              inputMode="numeric"
              maxLength={1}
              autoFocus={i === 0}
              disabled={submitting}
              value={digit}
              onChange={(e) => handleChange(i, e.target.value)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              onPaste={handlePaste}
              aria-label={`PIN digit ${i + 1}`}
              className="h-12 w-10 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] text-center font-mono text-lg font-semibold tabular-nums text-[var(--text)] transition focus:border-[var(--text)] focus:outline-none sm:h-13 sm:w-11"
            />
          ))}
        </motion.div>

        {error && (
          <div className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-[#ff3b1f]/40 bg-[#ff3b1f]/12 px-3 py-1 font-mono text-[11px] text-[#ff5a42]">
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>{error}</span>
          </div>
        )}
      </motion.div>
    </div>
  );
}
