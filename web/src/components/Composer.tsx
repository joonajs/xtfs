import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { ArrowUp, Flame, Paperclip } from 'lucide-react';

export function Composer({
  burn,
  onToggleBurn,
  onSendText,
  onUploadFiles,
  fileInputRef,
}: {
  burn: boolean;
  onToggleBurn: () => void;
  onSendText: (text: string, burn: boolean) => Promise<void>;
  onUploadFiles: (files: FileList, burn: boolean) => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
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

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      onUploadFiles(files, burn);
    }
    e.target.value = '';
  };

  const canSend = Boolean(text.trim()) && !sending;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(12px+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pb-[calc(20px+env(safe-area-inset-bottom))]">
      <div data-shatter className="pointer-events-auto mx-auto max-w-[680px]">
        <div
          className={`flex items-end gap-1.5 rounded-[4px] panel-surface p-1.5 shadow-[var(--shadow-float)] transition-colors focus-within:border-[var(--accent)]/60 ${
            burn ? 'border-[var(--accent)]/70' : ''
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={handleFileChange}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Attach files"
            aria-label="Attach files"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[3px] text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] active:scale-95 cursor-pointer"
          >
            <Paperclip className="h-[17px] w-[17px]" />
          </button>

          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              burn
                ? 'One-time note or link…'
                : 'Paste text, link, or code…'
            }
            className="code-scroll max-h-[150px] min-h-[40px] flex-1 resize-none bg-transparent px-2 py-2 text-sm leading-5 text-[var(--text)] placeholder:text-[var(--text-subtle)] focus:outline-none"
          />

          <button
            type="button"
            onClick={onToggleBurn}
            aria-pressed={burn}
            title={burn ? 'Burn after read is on' : 'Toggle burn after read'}
            aria-label="Toggle burn after read"
            className={`flex h-10 min-w-[40px] shrink-0 items-center justify-center gap-1 rounded-[3px] px-2.5 text-xs font-medium transition active:scale-95 cursor-pointer ${
              burn
                ? 'border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
            }`}
          >
            <Flame className="h-4 w-4" />
            {burn && <span className="hidden font-mono text-[11px] sm:inline">1×</span>}
          </button>

          <button
            type="button"
            onClick={() => void submit()}
            disabled={!canSend}
            aria-label="Send"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[3px] transition active:scale-95 ${
              canSend
                ? 'btn-accent cursor-pointer'
                : 'bg-[var(--surface-2)] text-[var(--text-subtle)] opacity-60 cursor-not-allowed'
            }`}
          >
            <ArrowUp className="h-[17px] w-[17px]" />
          </button>
        </div>
      </div>
    </div>
  );
}
