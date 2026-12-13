import { Check, Copy, Download, Eye, Flame, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { formatBytes, getExtensionLabel, middleEllipsis } from '../../lib/format';
import { detectLanguageFromFilename, TOKEN_CLASSES, tokenizeLine } from '../../lib/highlight';
import type { RoomItem } from '../../lib/types';
import { BurnBadge } from '../BurnBadge';
import { CardMeta } from './CardMeta';
import { CardShell } from './CardShell';

const MAX_TEXT_PREVIEW_BYTES = 1024 * 1024; // 1 MB inline preview limit

function getPreviewKind(item: RoomItem): 'pdf' | 'text' | null {
  if (item.burn) return null;
  const baseMime = (item.mime.split(';')[0] ?? '').trim().toLowerCase();
  if (baseMime === 'application/pdf') return 'pdf';
  if (item.size > MAX_TEXT_PREVIEW_BYTES) return null;
  if (
    baseMime === 'text/plain' ||
    baseMime === 'text/csv' ||
    baseMime === 'application/json' ||
    baseMime === 'application/xml' ||
    baseMime === 'text/css' ||
    baseMime === 'application/javascript' ||
    detectLanguageFromFilename(item.name) !== undefined
  ) {
    return 'text';
  }
  return null;
}

export function FileCard({
  item,
  nowMs,
  readOnly = false,
  onCopy,
  onDelete,
}: {
  item: RoomItem;
  nowMs: number;
  readOnly?: boolean;
  onCopy: (text: string, label?: string) => void;
  onDelete: (id: string) => void;
}) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [copied, setCopied] = useState(false);

  const ext = getExtensionLabel(item.name);
  const inlineUrl = `/api/files/${encodeURIComponent(item.id)}`;
  const dlUrl = `/api/files/${encodeURIComponent(item.id)}?dl=1`;
  const previewKind = getPreviewKind(item);
  const lang = detectLanguageFromFilename(item.name);

  useEffect(() => {
    if (!previewOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewOpen]);

  useEffect(() => {
    if (!previewOpen || previewKind !== 'text' || previewText !== null) return;
    let active = true;
    setLoadingPreview(true);
    setPreviewError(null);
    fetch(inlineUrl, { credentials: 'same-origin' })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load preview');
        return res.text();
      })
      .then((txt) => {
        if (active) setPreviewText(txt);
      })
      .catch((err) => {
        if (active) setPreviewError(err instanceof Error ? err.message : 'Preview unavailable');
      })
      .finally(() => {
        if (active) setLoadingPreview(false);
      });
    return () => {
      active = false;
    };
  }, [previewOpen, previewKind, previewText, inlineUrl]);

  const handleCopyPreview = () => {
    if (previewText === null) return;
    onCopy(previewText, 'File content copied');
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <>
      <CardShell itemId={item.id} burn={item.burn}>
        {item.burn && (
          <div className="mb-2.5">
            <BurnBadge />
          </div>
        )}

        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[3px] border border-[var(--border)] border-l-2 border-l-[var(--accent)] bg-[var(--surface-2)] font-mono text-[10px] font-semibold tracking-tight text-[var(--text)]">
            {ext}
          </div>

          <div className="min-w-0 flex-1">
            <p title={item.name} className="truncate text-sm font-medium text-[var(--text)]">
              {middleEllipsis(item.name, 30)}
            </p>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
              {formatBytes(item.size)}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {previewKind && (
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                title={`Preview ${item.name}`}
                aria-label={`Preview ${item.name}`}
                className="flex h-8 w-8 items-center justify-center rounded-[3px] border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text-muted)] transition hover:bg-[var(--surface-3)] hover:text-[var(--text)] cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
              </button>
            )}

            <a
              href={dlUrl}
              download={item.name}
              draggable={false}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-[3px] px-3 text-xs font-medium transition active:scale-[0.98] ${
                item.burn ? 'btn-accent' : 'btn-primary'
              }`}
            >
              {item.burn ? (
                <Flame className="h-3.5 w-3.5" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>{item.burn ? 'Download once' : 'Save'}</span>
            </a>
          </div>
        </div>

        <CardMeta
          item={item}
          nowMs={nowMs}
          downloadHref={dlUrl}
          hideDownload={item.burn}
          readOnly={readOnly}
          onDelete={onDelete}
        />
      </CardShell>

      <AnimatePresence>
        {previewOpen && previewKind && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`Preview ${item.name}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={() => setPreviewOpen(false)}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/82 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.98, y: 6 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 4 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-[84dvh] w-full max-w-4xl flex-col overflow-hidden rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-1)] shadow-[var(--shadow-float)]"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--text)]">{item.name}</p>
                  <p className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                    {formatBytes(item.size)}
                    {lang ? ` · ${lang.toUpperCase()}` : ''}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {previewKind === 'text' && previewText !== null && (
                    <button
                      type="button"
                      onClick={handleCopyPreview}
                      className="inline-flex h-8 items-center gap-1.5 rounded-[3px] border border-[var(--border-strong)] bg-[var(--surface-2)] px-2.5 text-xs font-medium text-[var(--text)] transition hover:bg-[var(--surface-3)] cursor-pointer"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-[var(--live)]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  )}

                  <a
                    href={dlUrl}
                    download={item.name}
                    draggable={false}
                    className="inline-flex h-8 items-center gap-1.5 rounded-[3px] btn-primary px-3 text-xs font-medium transition"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Save</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => setPreviewOpen(false)}
                    aria-label="Close preview"
                    className="flex h-8 w-8 items-center justify-center rounded-[3px] border border-[var(--border)] text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-hidden bg-[var(--surface-2)]">
                {previewKind === 'pdf' ? (
                  <iframe
                    src={inlineUrl}
                    title={item.name}
                    className="h-full w-full border-0 bg-white"
                  />
                ) : loadingPreview ? (
                  <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
                    Loading preview…
                  </div>
                ) : previewError ? (
                  <div className="flex h-full items-center justify-center text-xs text-[var(--accent-text)]">
                    {previewError}
                  </div>
                ) : (
                  <div className="code-scroll h-full overflow-auto p-4 font-mono text-xs leading-relaxed">
                    <div className="flex min-w-max gap-4">
                      <div
                        aria-hidden="true"
                        className="select-none text-right text-[11px] leading-relaxed text-[var(--text-subtle)] tabular-nums"
                      >
                        {(previewText ?? '').split(/\r?\n/).map((_, idx) => (
                          <div key={idx}>{idx + 1}</div>
                        ))}
                      </div>
                      <pre className="m-0 flex-1">
                        <code>
                          {(previewText ?? '').split(/\r?\n/).map((line, lineIdx) => {
                            const tokens = lang ? tokenizeLine(line, lang) : null;
                            return (
                              <div key={lineIdx}>
                                {tokens === null ? (
                                  line || '\u00A0'
                                ) : tokens.length === 0 ? (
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
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
