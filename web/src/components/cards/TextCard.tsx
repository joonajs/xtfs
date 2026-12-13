import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, ExternalLink, Eye, Flame, Globe } from 'lucide-react';
import { classifyText } from '../../lib/format';
import type { RoomItem } from '../../lib/types';
import { BurnBadge } from '../BurnBadge';
import { CardMeta } from './CardMeta';

export function TextCard({
  item,
  nowMs,
  revealedText,
  onCopy,
  onDelete,
  onRevealBurnText,
}: {
  item: RoomItem;
  nowMs: number;
  revealedText?: string;
  onCopy: (text: string, label?: string) => void;
  onDelete: (id: string) => void;
  onRevealBurnText: (id: string) => Promise<string | null>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [revealing, setRevealing] = useState(false);

  if (item.burn && revealedText === undefined) {
    const handleReveal = async () => {
      if (revealing) return;
      setRevealing(true);
      const val = await onRevealBurnText(item.id);
      if (val) {
        onCopy(val, 'Revealed & copied');
      }
      setRevealing(false);
    };

    return (
      <div className="group rounded-[18px] card-surface p-4">
        <div className="mb-3">
          <BurnBadge label="Burn note" />
        </div>
        <div className="rounded-xl border border-dashed border-[#ff5a3c]/30 bg-[#ff5a3c]/[0.06] p-4 text-center">
          <Flame className="mx-auto h-5 w-5 text-[#ff5a3c]" />
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            Hidden secret snippet ({item.size} bytes)
          </p>
          <button
            type="button"
            disabled={revealing}
            onClick={() => void handleReveal()}
            className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#ff5a3c] px-4 text-xs font-medium text-white transition hover:opacity-95 active:scale-[0.98] cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{revealing ? 'Revealing…' : 'Reveal & burn'}</span>
          </button>
        </div>
        <CardMeta item={item} nowMs={nowMs} hideDownload onDelete={onDelete} />
      </div>
    );
  }

  const bodyText = revealedText ?? item.text ?? '';
  const classification = classifyText(bodyText);

  const triggerCopy = () => {
    onCopy(bodyText, 'Copied');
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  if (classification.kind === 'url') {
    return (
      <div className="group rounded-[18px] card-surface p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-2)]/30 bg-[var(--accent-2)]/12 text-[var(--accent-2)]">
              <Globe className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold tracking-tight text-[var(--text)]">
                {classification.displayHost}
              </p>
              <p className="mt-0.5 line-clamp-2 break-all font-mono text-[11px] leading-relaxed text-[var(--text-muted)]">
                {classification.url.href}
              </p>
            </div>
          </div>

          <a
            href={classification.url.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 sm:h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-2)] px-3.5 sm:px-3 text-xs font-medium text-[var(--text)] transition hover:bg-[var(--surface-3)]"
          >
            <span>Open</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <CardMeta
          item={item}
          nowMs={nowMs}
          copyValue={classification.url.href}
          onCopy={(v) => onCopy(v, 'Link copied')}
          onDelete={onDelete}
        />
      </div>
    );
  }

  if (classification.kind === 'code') {
    const lines = bodyText.split(/\r?\n/);
    const isLong = lines.length > 9 || bodyText.length > 420;

    return (
      <div className="group rounded-[18px] card-surface p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            Snippet · {lines.length} lines
          </span>
          <button
            type="button"
            onClick={triggerCopy}
            className="inline-flex h-11 sm:h-7 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-3 sm:px-2 text-[11px] font-medium text-[var(--text-muted)] transition hover:text-[var(--text)] cursor-pointer"
          >
            {copied ? (
              <Check className="h-3 w-3 text-[var(--live)]" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <pre
          className={`code-scroll overflow-x-auto rounded-xl border border-[var(--border)] bg-[var(--surface-2)] p-3 font-mono text-xs leading-relaxed text-[var(--text)] ${
            !expanded && isLong ? 'max-h-48 overflow-y-hidden' : 'max-h-[420px] overflow-y-auto'
          }`}
        >
          <code>{bodyText}</code>
        </pre>

        {isLong && (
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-2)] hover:underline cursor-pointer"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Show less</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>Expand snippet</span>
              </>
            )}
          </button>
        )}

        <CardMeta
          item={item}
          nowMs={nowMs}
          onDelete={onDelete}
        />
      </div>
    );
  }

  return (
    <div className="group rounded-[18px] card-surface p-4">
      <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--text)]">
        {bodyText}
      </p>
      <CardMeta
        item={item}
        nowMs={nowMs}
        copyValue={bodyText}
        onCopy={(v) => onCopy(v, 'Text copied')}
        onDelete={onDelete}
      />
    </div>
  );
}
