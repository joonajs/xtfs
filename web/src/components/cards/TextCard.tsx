import { useState } from 'react';
import { Check, ChevronDown, ChevronUp, Copy, ExternalLink, Eye, Flame, Globe } from 'lucide-react';
import { classifyText } from '../../lib/format';
import type { RoomItem } from '../../lib/types';
import { BurnBadge } from '../BurnBadge';
import { CardMeta } from './CardMeta';
import { CardShell } from './CardShell';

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
      <CardShell itemId={item.id} burn>
        <div className="mb-3">
          <BurnBadge label="1× BURN NOTE" />
        </div>
        <div className="rounded-lg border border-dashed border-[#ff3b1f]/35 bg-[#ff3b1f]/[0.05] p-4 text-center">
          <div className="flex items-center justify-center gap-2 font-mono text-xs tracking-widest text-[#ff5a42]/80 select-none">
            <Flame className="h-4 w-4 text-[#ff3b1f]" />
            <span>▓▒░ 0x4A · CIPHER ░▒▓</span>
          </div>
          <p className="mt-1.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
            {item.size} BYTES // HIDDEN
          </p>
          <button
            type="button"
            disabled={revealing}
            onClick={() => void handleReveal()}
            className="mt-3 inline-flex h-11 sm:h-9 items-center gap-1.5 rounded-lg bg-[#ff3b1f] px-4 font-mono text-[11px] font-semibold uppercase tracking-wider text-white transition hover:opacity-95 active:scale-[0.98] cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{revealing ? 'Revealing…' : 'Reveal & burn'}</span>
          </button>
        </div>
        <CardMeta item={item} nowMs={nowMs} hideDownload onDelete={onDelete} />
      </CardShell>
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
      <CardShell itemId={item.id}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)]">
              <Globe className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="truncate font-mono text-xs font-semibold uppercase tracking-wider text-[var(--text)]">
                {classification.displayHost}
              </p>
              <p className="mt-1 line-clamp-2 [overflow-wrap:anywhere] font-mono text-[11px] leading-relaxed text-[var(--text-muted)]">
                {classification.url.href}
              </p>
            </div>
          </div>

          <a
            href={classification.url.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 sm:h-8 shrink-0 items-center gap-1.5 rounded-lg btn-primary px-3 font-mono text-[11px] font-semibold uppercase tracking-wider transition hover:opacity-90"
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
      </CardShell>
    );
  }

  if (classification.kind === 'code') {
    const lines = bodyText.split(/\r?\n/);
    const isLong = lines.length > 9 || bodyText.length > 420;

    return (
      <CardShell itemId={item.id}>
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <span className="rounded border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
            SRC // {lines.length}L
          </span>
          <button
            type="button"
            onClick={triggerCopy}
            className="inline-flex h-11 sm:h-7 items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 sm:px-2 font-mono text-[10px] font-medium uppercase tracking-wider text-[var(--text)] transition hover:bg-[var(--surface-3)] cursor-pointer"
          >
            {copied ? (
              <Check className="h-3 w-3 text-[var(--live)]" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <div
          className={`code-scroll overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3 font-mono text-xs leading-relaxed text-[var(--text)] ${
            !expanded && isLong ? 'max-h-48 overflow-y-hidden' : 'max-h-[420px] overflow-y-auto'
          }`}
        >
          <div className="flex min-w-max gap-3">
            <div
              aria-hidden="true"
              className="select-none text-right text-[10px] leading-relaxed text-[var(--text-subtle)] tabular-nums"
            >
              {lines.map((_, idx) => (
                <div key={idx}>{String(idx + 1).padStart(2, '0')}</div>
              ))}
            </div>
            <pre className="m-0 flex-1">
              <code>{bodyText}</code>
            </pre>
          </div>
        </div>

        {isLong && (
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="mt-2 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Collapse</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>Expand all ({lines.length}L)</span>
              </>
            )}
          </button>
        )}

        <CardMeta item={item} nowMs={nowMs} onDelete={onDelete} />
      </CardShell>
    );
  }

  return (
    <CardShell itemId={item.id}>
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
    </CardShell>
  );
}
