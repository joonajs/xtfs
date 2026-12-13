import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowUp, Flame, Paperclip } from 'lucide-react';

export function Composer({
  burn,
  onToggleBurn,
  onSendText,
  onAttachFiles,
  variant = 'floating',
  onSent,
}: {
  burn: boolean;
  onToggleBurn: () => void;
  onSendText: (text: string, burn: boolean) => Promise<void>;
  onAttachFiles: () => void;
  variant?: 'floating' | 'embedded';
  onSent?: () => void;
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  }, [text]);

  const submit = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      await onSendText(text, burn);
      setText('');
      onSent?.();
    } catch {
      // toast handled by useRoom
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void submit();
    }
  };

  const canSend = Boolean(text.trim()) && !sending;
  const embedded = variant === 'embedded';

  const inputBar = (
    <div
      className={`flex items-end gap-1 rounded-[4px] transition-colors focus-within:border-[var(--accent)]/60 ${
        embedded
          ? 'border border-[var(--border-strong)] bg-[var(--surface-1)] p-1'
          : 'panel-surface gap-1.5 p-1.5 shadow-[var(--shadow-float)]'
      } ${burn ? 'border-[var(--accent)]/70' : ''}`}
    >
      <button
        type="button"
        onClick={onAttachFiles}
        title="Attach files"
        aria-label="Attach files"
        className={`flex shrink-0 items-center justify-center rounded-[3px] text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] active:scale-95 cursor-pointer ${
          embedded ? 'h-8 w-8' : 'h-10 w-10'
        }`}
      >
        <Paperclip className={embedded ? 'h-4 w-4' : 'h-[17px] w-[17px]'} />
      </button>

      <textarea
        ref={textareaRef}
        rows={1}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={burn ? 'One-time note or link…' : 'Message, link, or code…'}
        className={`code-scroll max-h-[150px] flex-1 resize-none bg-transparent text-[var(--text)] placeholder:text-[var(--text-subtle)] focus:outline-none ${
          embedded
            ? 'min-h-[32px] px-1.5 py-1.5 text-[13px] leading-5'
            : 'min-h-[40px] px-2 py-2 text-sm leading-5'
        }`}
      />

      <button
        type="button"
        onClick={onToggleBurn}
        aria-pressed={burn}
        title={burn ? 'Burn after read is on' : 'Toggle burn after read'}
        aria-label="Toggle burn after read"
        className={`flex shrink-0 items-center justify-center gap-1 rounded-[3px] text-xs font-medium transition active:scale-95 cursor-pointer ${
          embedded ? 'h-8 min-w-[32px] px-1.5' : 'h-10 min-w-[40px] px-2.5'
        } ${
          burn
            ? 'border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
            : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
        }`}
      >
        <Flame className={embedded ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
        {burn && (
          <span className={`font-mono text-[11px] ${embedded ? 'inline' : 'hidden sm:inline'}`}>
            1×
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={() => void submit()}
        disabled={!canSend}
        aria-label="Send"
        className={`flex shrink-0 items-center justify-center rounded-[3px] transition active:scale-95 ${
          embedded ? 'h-8 w-8' : 'h-10 w-10'
        } ${
          canSend
            ? 'btn-accent cursor-pointer'
            : 'bg-[var(--surface-2)] text-[var(--text-subtle)] opacity-60 cursor-not-allowed'
        }`}
      >
        <ArrowUp className={embedded ? 'h-4 w-4' : 'h-[17px] w-[17px]'} />
      </button>
    </div>
  );

  if (embedded) {
    return inputBar;
  }

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(12px+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pb-[calc(20px+env(safe-area-inset-bottom))]">
      <div data-shatter className="pointer-events-auto mx-auto max-w-[680px]">
        {inputBar}
      </div>
    </div>
  );
}
