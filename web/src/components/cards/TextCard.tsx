import { Fragment, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, ChevronDown, ChevronUp, Copy, Eye, Link2 } from 'lucide-react';
import { classifyText, formatBytes } from '../../lib/format';
import { TOKEN_CLASSES, tokenizeLine } from '../../lib/highlight';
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
  readOnly = false,
  compact = false,
  isSelf = false,
  onCopy,
  onDelete,
  onRevealBurnText,
}: {
  item: RoomItem;
  nowMs: number;
  readOnly?: boolean;
  compact?: boolean;
  isSelf?: boolean;
  onCopy: (text: string, label?: string) => void;
  onDelete: (id: string) => void;
  onRevealBurnText: (item: RoomItem) => Promise<string | null>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  if (item.burn) {
    const handleReveal = async () => {
      if (revealing) return;
      setRevealing(true);
      await onRevealBurnText(item);
      setRevealing(false);
    };

    const shellClass = compact ? 'p-3' : 'p-4';

    return (
      <CardShell itemId={item.id} burn className={shellClass}>
        <div className="mb-2.5">
          <BurnBadge label="One-time note" />
        </div>
        <div className="rounded-[3px] border border-dashed border-[var(--accent-border)] bg-[var(--surface-2)]/70 p-3">
          <div className="space-y-2 opacity-50" aria-hidden="true">
            <div className="h-2 w-4/5 rounded-[1px] bg-[var(--surface-3)]" />
            <div className="h-2 w-3/5 rounded-[1px] bg-[var(--surface-3)]" />
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {formatBytes(item.size)} hidden
            </span>
            <button
              type="button"
              disabled={revealing}
              onClick={() => void handleReveal()}
              className="inline-flex h-8 items-center gap-1.5 rounded-[3px] btn-accent px-3 text-xs font-medium transition active:scale-[0.98] cursor-pointer disabled:opacity-60"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{revealing ? 'Revealing…' : 'Reveal once'}</span>
            </button>
          </div>
        </div>
        <CardMeta
          item={item}
          nowMs={nowMs}
          hideDownload
          readOnly={readOnly}
          compact={compact}
          isSelf={isSelf}
          onDelete={onDelete}
        />
      </CardShell>
    );
  }

  const shellClass = compact ? 'p-3' : 'p-4';
  const bodyText = item.text ?? '';
  const classification = classifyText(bodyText);

  const triggerCopy = (val: string) => {
    onCopy(val, 'Copied');
    setCopied(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopied(false), 1600);
  };

  if (classification.kind === 'url') {
    return (
      <CardShell itemId={item.id} className={shellClass}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <Link2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              <p className="truncate text-sm font-medium text-[var(--text)]">
                {classification.displayHost}
              </p>
            </div>
            <p className="mt-1 line-clamp-2 break-words font-mono text-xs leading-relaxed text-[var(--text-muted)]">
              <BreakableUrl href={classification.url.href} />
            </p>
          </div>

          <a
            href={classification.url.href}
            target="_blank"
            rel="noopener noreferrer"
            draggable={false}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[3px] btn-accent px-3 text-xs font-medium transition active:scale-[0.98]"
          >
            <span>Open</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>

        <CardMeta
          item={item}
          nowMs={nowMs}
          copyValue={classification.url.href}
          readOnly={readOnly}
          compact={compact}
          isSelf={isSelf}
          onCopy={(v) => onCopy(v, 'Link copied')}
          onDelete={onDelete}
        />
      </CardShell>
    );
  }

  if (classification.kind === 'code') {
    const codeText = classification.code;
    const lines = codeText.split(/\r?\n/);
    const isLong = lines.length > 9 || codeText.length > 420;

    return (
      <CardShell itemId={item.id} className={shellClass}>
        <div className="overflow-hidden rounded-[3px] border border-[var(--border)] bg-[var(--surface-2)]">
          <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-1.5">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-subtle)]">
              {classification.language ?? `${lines.length} ${lines.length === 1 ? 'line' : 'lines'}`}
            </span>
            <button
              type="button"
              onClick={() => triggerCopy(codeText)}
              className="inline-flex h-6 items-center gap-1 rounded-[2px] border border-transparent px-1.5 text-[11px] font-medium text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:bg-[var(--surface-3)] hover:text-[var(--text)] cursor-pointer"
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
            className={`code-scroll overflow-x-auto p-3 font-mono text-xs leading-relaxed text-[var(--text)] ${
              !expanded && isLong ? 'max-h-48 overflow-y-hidden' : 'max-h-[400px] overflow-y-auto'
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
                <code>
                  {lines.map((line, lineIdx) => {
                    const tokens = tokenizeLine(line, classification.language);
                    return (
                      <div key={lineIdx}>
                        {tokens.length === 0 ? (
                          '\u00A0'
                        ) : (
                          tokens.map((tok, tokIdx) => (
                            <span key={tokIdx} className={TOKEN_CLASSES[tok.kind]}>
                              {tok.text}
                            </span>
                          ))
                        )}
                      </div>
                    );
                  })}
                </code>
              </pre>
            </div>
          </div>
        </div>

        {isLong && (
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="mt-2 inline-flex items-center gap-1 text-xs text-[var(--text-muted)] transition hover:text-[var(--text)] cursor-pointer"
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

        <CardMeta
          item={item}
          nowMs={nowMs}
          readOnly={readOnly}
          compact={compact}
          isSelf={isSelf}
          onDelete={onDelete}
        />
      </CardShell>
    );
  }

  const noteLines = bodyText.split(/\r?\n/);
  const isLongNote = noteLines.length > 8 || bodyText.length > 420;

  return (
    <CardShell itemId={item.id} className={shellClass}>
      <p
        className={`whitespace-pre-wrap break-words ${
          compact ? 'text-[13px] leading-relaxed' : 'text-sm leading-relaxed'
        } text-[var(--text)] ${!expanded && isLongNote ? 'line-clamp-8' : ''}`}
      >
        {bodyText}
      </p>
      {isLongNote && (
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          className="mt-2 inline-flex items-center gap-1 text-xs text-[var(--text-muted)] transition hover:text-[var(--text)] cursor-pointer"
        >
          {expanded ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              <span>Show less</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              <span>Show more</span>
            </>
          )}
        </button>
      )}
      <CardMeta
        item={item}
        nowMs={nowMs}
        copyValue={bodyText}
        readOnly={readOnly}
        compact={compact}
        isSelf={isSelf}
        onCopy={(v) => onCopy(v, 'Text copied')}
        onDelete={onDelete}
      />
    </CardShell>
  );
}
