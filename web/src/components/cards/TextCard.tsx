import { Fragment, useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, ChevronUp, Copy, Eye } from 'lucide-react';
import { classifyText } from '../../lib/format';
import type { RoomItem } from '../../lib/types';
import { BurnBadge } from '../BurnBadge';
import { CardMeta } from './CardMeta';
import { CardShell } from './CardShell';

function BreakableUrl({ href }: { href: string }) {
  const parts = href.split('/');
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {part}
          {i < parts.length - 1 && (
            <>
              /<wbr />
            </>
          )}
        </Fragment>
      ))}
    </>
  );
}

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
          <BurnBadge label="One-time note" />
        </div>
        <div className="rounded-[4px] border border-dashed border-[var(--accent)]/40 bg-[var(--surface-2)]/70 p-4">
          <div className="space-y-2 opacity-60" aria-hidden="true">
            <div className="h-2.5 w-4/5 rounded-[2px] bg-[var(--surface-3)]" />
            <div className="h-2.5 w-3/5 rounded-[2px] bg-[var(--surface-3)]" />
          </div>
          <div className="mt-4 flex items-center justify-between gap-2">
            <span className="text-xs tabular-nums text-[var(--text-muted)]">
              {item.size} bytes hidden
            </span>
            <button
              type="button"
              disabled={revealing}
              onClick={() => void handleReveal()}
              className="inline-flex h-11 sm:h-8 items-center gap-1.5 rounded-[4px] btn-accent px-3.5 text-xs font-medium transition active:scale-[0.98] cursor-pointer"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{revealing ? 'Revealing…' : 'Reveal once'}</span>
            </button>
          </div>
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
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-[var(--text)]">
              {classification.displayHost}
            </p>
            <p className="mt-1 line-clamp-2 break-words font-mono text-xs leading-relaxed text-[var(--text-muted)]">
              <BreakableUrl href={classification.url.href} />
            </p>
          </div>

          <a
            href={classification.url.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 sm:h-8 shrink-0 items-center gap-1 rounded-[4px] btn-accent px-3 text-xs font-medium transition active:scale-[0.98]"
          >
            <span>Open</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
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
        <div className="relative">
          <button
            type="button"
            onClick={triggerCopy}
            className="absolute right-2 top-2 z-10 inline-flex h-11 sm:h-7 items-center gap-1.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-1)]/95 px-3 sm:px-2 text-xs font-medium text-[var(--text-muted)] backdrop-blur-sm transition hover:border-[var(--accent)]/60 hover:text-[var(--text)] cursor-pointer"
          >
            {copied ? (
              <Check className="h-3 w-3 text-[var(--live)]" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>

          <div
            className={`code-scroll overflow-x-auto rounded-[4px] border border-[var(--border)] bg-[var(--surface-2)]/85 p-3 pr-20 font-mono text-xs leading-relaxed text-[var(--text)] ${
              !expanded && isLong ? 'max-h-48 overflow-y-hidden' : 'max-h-[420px] overflow-y-auto'
            }`}
          >
            <div className="flex min-w-max gap-3">
              <div
                aria-hidden="true"
                className="select-none text-right text-[11px] leading-relaxed text-[var(--text-subtle)] tabular-nums"
              >
                {lines.map((_, idx) => (
                  <div key={idx}>{idx + 1}</div>
                ))}
              </div>
              <pre className="m-0 flex-1">
                <code>{bodyText}</code>
              </pre>
            </div>
          </div>
        </div>

        {isLong && (
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="mt-2 inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Show less</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" />
                <span>Show all {lines.length} lines</span>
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
