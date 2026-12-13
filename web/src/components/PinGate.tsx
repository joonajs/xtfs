import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { motion } from 'motion/react';
import { ApiError } from '../lib/api';
import { XtempsMark } from './XtempsLogo';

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
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="w-full max-w-sm rounded-[4px] card-surface p-8 text-center"
        >
          <XtempsMark className="mx-auto h-7 w-7 text-[var(--text)]" />
          <h1 className="mt-5 text-base font-medium tracking-tight text-[var(--text)]">
            Private room
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
            Scan the host&apos;s QR code or open the full invite link to join.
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
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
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
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        className="w-full max-w-sm rounded-[4px] card-surface p-8 text-center"
      >
        <XtempsMark className="mx-auto h-7 w-7 text-[var(--text)]" />
        <h1 className="mt-5 text-base font-medium tracking-tight text-[var(--text)]">
          Enter room PIN
        </h1>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
          Type the 6-digit code shown in the host terminal.
        </p>

        <motion.div
          key={shakeKey}
          animate={shakeKey > 0 ? { x: [0, -6, 6, -4, 4, 0] } : undefined}
          transition={{ duration: 0.28 }}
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
              autoComplete="one-time-code"
              maxLength={1}
              autoFocus={i === 0}
              disabled={submitting}
              value={digit}
              onChange={(e) => handleChange(i, e.target.value)}
              onKeyDown={(e) => handleKeyDown(i, e)}
              onPaste={handlePaste}
              aria-label={`PIN digit ${i + 1}`}
              className="h-12 w-10 rounded-[3px] border border-[var(--border-strong)] bg-[var(--surface-2)] text-center font-mono text-base font-medium tabular-nums text-[var(--text)] transition focus:border-[var(--accent)] focus:outline-none sm:w-11"
            />
          ))}
        </motion.div>

        {error && (
          <p className="mt-4 text-xs font-medium text-[var(--accent-text)]">{error}</p>
        )}
      </motion.div>
    </div>
  );
}
