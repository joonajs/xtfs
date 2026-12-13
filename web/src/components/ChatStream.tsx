import { ArrowDown, MessageSquareCode } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RevealedBurnItem, RoomItem } from '../lib/types';
import { Composer } from './Composer';
import { ProgressiveTopBlur } from './ProgressiveTopBlur';
import { RevealedBurnCard } from './cards/RevealedBurnCard';
import { TextCard } from './cards/TextCard';

type StreamEntry =
  | { kind: 'item'; id: string; createdAt: number; item: RoomItem }
  | { kind: 'revealed'; id: string; createdAt: number; note: RevealedBurnItem };

export function ChatStream({
  textItems,
  revealedNotes,
  myPeerId,
  readOnly,
  burn,
  safeBottom = false,
  onToggleBurn,
  onSendText,
  onAttachFiles,
  onCopy,
  onDelete,
  onRevealBurnText,
  onDismissRevealedNote,
}: {
  textItems: RoomItem[];
  revealedNotes: RevealedBurnItem[];
  myPeerId: string;
  readOnly: boolean;
  burn: boolean;
  safeBottom?: boolean;
  onToggleBurn: () => void;
  onSendText: (text: string, burn: boolean) => Promise<void>;
  onAttachFiles: () => void;
  onCopy: (text: string, label?: string) => void;
  onDelete: (id: string) => void;
  onRevealBurnText: (item: RoomItem) => Promise<string | null>;
  onDismissRevealedNote: (id: string) => void;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [hasUnreadBelow, setHasUnreadBelow] = useState(false);
  const [hasContentAbove, setHasContentAbove] = useState(false);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const didInitScrollRef = useRef(false);
  const forceScrollRef = useRef(false);
  const prevCountRef = useRef(0);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const entries = useMemo<StreamEntry[]>(() => {
    const list: StreamEntry[] = [
      ...textItems.map((item) => ({
        kind: 'item' as const,
        id: item.id,
        createdAt: item.createdAt,
        item,
      })),
      ...revealedNotes.map((note) => ({
        kind: 'revealed' as const,
        id: `revealed-${note.id}`,
        createdAt: note.createdAt,
        note,
      })),
    ];
    list.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
    return list;
  }, [textItems, revealedNotes]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    isNearBottomRef.current = true;
    setHasUnreadBelow(false);
  }, []);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 72;
    isNearBottomRef.current = nearBottom;
    setHasContentAbove(el.scrollTop > 4);
    if (nearBottom && hasUnreadBelow) {
      setHasUnreadBelow(false);
    }
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    if (!didInitScrollRef.current) {
      didInitScrollRef.current = true;
      prevCountRef.current = entries.length;
      if (entries.length > 0) {
        el.scrollTop = el.scrollHeight;
        setHasContentAbove(el.scrollTop > 4);
      }
      return;
    }

    const grew = entries.length > prevCountRef.current;
    prevCountRef.current = entries.length;

    if (!grew) {
      setHasContentAbove(el.scrollTop > 4);
      return;
    }

    const latest = entries[entries.length - 1];
    const fromSelf =
      latest?.kind === 'item'
        ? latest.item.from.peerId === myPeerId
        : latest?.kind === 'revealed';

    if (forceScrollRef.current || isNearBottomRef.current || fromSelf) {
      forceScrollRef.current = false;
      window.requestAnimationFrame(() => {
        scrollToBottom('smooth');
        if (scrollRef.current) {
          setHasContentAbove(scrollRef.current.scrollTop > 4);
        }
      });
    } else {
      setHasUnreadBelow(true);
    }
  }, [entries, myPeerId, scrollToBottom]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <ProgressiveTopBlur visible={hasContentAbove} heightClass="h-9" />
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="code-scroll min-h-0 flex-1 overflow-y-auto px-3.5 py-3"
      >
        {entries.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center">
            <div className="flex h-9 w-9 items-center justify-center rounded-[3px] border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-subtle)]">
              <MessageSquareCode className="h-4 w-4" />
            </div>
            <p className="mt-3 text-xs font-medium text-[var(--text-muted)]">
              Chat, links &amp; code
            </p>
            <p className="mt-1 max-w-[240px] text-[11px] leading-relaxed text-[var(--text-subtle)]">
              {readOnly
                ? 'Shared notes and code snippets will appear here live.'
                : 'Send messages, paste links, or drop code snippets with syntax highlighting.'}
            </p>
          </div>
        ) : (
          <div className="mx-auto flex min-h-full w-full max-w-2xl flex-col justify-end gap-2.5">
            <AnimatePresence initial={false}>
              {entries.map((entry) => (
                <motion.div
                  key={entry.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.14, ease: 'easeOut' }}
                >
                  {entry.kind === 'revealed' ? (
                    <RevealedBurnCard
                      note={entry.note}
                      nowMs={nowMs}
                      compact
                      onCopy={onCopy}
                      onDismiss={onDismissRevealedNote}
                    />
                  ) : (
                    <TextCard
                      item={entry.item}
                      nowMs={nowMs}
                      readOnly={readOnly}
                      compact
                      isSelf={entry.item.from.peerId === myPeerId}
                      onCopy={onCopy}
                      onDelete={onDelete}
                      onRevealBurnText={onRevealBurnText}
                    />
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      <AnimatePresence>
        {hasUnreadBelow && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.14 }}
            onClick={() => scrollToBottom('smooth')}
            className="absolute bottom-[70px] left-1/2 z-20 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-[3px] panel-surface px-2.5 py-1 text-[11px] font-medium text-[var(--text)] shadow-[var(--shadow-popover)] transition hover:border-[var(--accent)]/60 cursor-pointer"
          >
            <ArrowDown className="h-3 w-3 text-[var(--accent)]" />
            <span>New messages</span>
          </motion.button>
        )}
      </AnimatePresence>

      {!readOnly && (
        <div
          className={`shrink-0 border-t border-[var(--border)] bg-[var(--bg-elevated)] px-3 pt-2.5 backdrop-blur-md ${
            safeBottom ? 'pb-[calc(10px+env(safe-area-inset-bottom))]' : 'pb-2.5'
          }`}
        >
          <div className="mx-auto w-full max-w-2xl">
            <Composer
              variant="embedded"
              burn={burn}
              onToggleBurn={onToggleBurn}
              onSendText={onSendText}
              onAttachFiles={onAttachFiles}
              onSent={() => {
                forceScrollRef.current = true;
                window.requestAnimationFrame(() => scrollToBottom('smooth'));
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
