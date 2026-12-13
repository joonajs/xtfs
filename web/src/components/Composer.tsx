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

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(12px+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pb-[calc(20px+env(safe-area-inset-bottom))]">
      <div className="pointer-events-auto mx-auto max-w-[720px]">
        <div
          className={`flex items-end gap-2 rounded-[20px] glass-surface p-2 shadow-[var(--shadow-float)] transition-colors ${
            burn ? 'border-[#ff5a3c]/45' : 'border-[var(--border-strong)]'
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
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] active:scale-95 cursor-pointer"
          >
            <Paperclip className="h-[18px] w-[18px]" />
          </button>

          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              burn
                ? 'Paste secret text or link (burns after read)…'
                : 'Paste text, a link, or code…'
            }
            className="code-scroll max-h-[150px] min-h-[44px] flex-1 resize-none bg-transparent py-2.5 text-sm leading-5 text-[var(--text)] placeholder:text-[var(--text-subtle)] focus:outline-none"
          />

          <button
            type="button"
            onClick={onToggleBurn}
            aria-pressed={burn}
            title={burn ? 'Burn after read: ON' : 'Burn after read: OFF'}
            aria-label="Toggle burn after read"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition active:scale-95 cursor-pointer ${
              burn
                ? 'border-[#ff5a3c]/45 bg-[#ff5a3c]/16 text-[#ff5a3c]'
                : 'border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
            }`}
          >
            <Flame className="h-[18px] w-[18px]" />
          </button>

          <button
            type="button"
            onClick={() => void submit()}
            disabled={!text.trim() || sending}
            aria-label="Send"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white transition active:scale-95 ${
              text.trim() && !sending
                ? burn
                  ? 'bg-[#ff5a3c] hover:opacity-95 cursor-pointer'
                  : 'accent-gradient hover:opacity-95 cursor-pointer'
                : 'bg-[var(--surface-3)] text-[var(--text-subtle)] opacity-60 cursor-not-allowed'
            }`}
          >
            <ArrowUp className="h-[18px] w-[18px]" />
          </button>
        </div>
      </div>
    </div>
  );
}
