import { Lock, Moon, QrCode, Sun } from 'lucide-react';
import { useState } from 'react';
import { formatBytes } from '../lib/format';
import type { ResolvedTheme } from '../lib/theme';
import type { Peer, RevealedBurnItem, RoomInfo, RoomItem } from '../lib/types';
import { ChatStream } from './ChatStream';
import { EndRoomButton } from './EndRoomButton';
import { PeerStack } from './PeerStack';
import { TtlRing } from './TtlRing';
import { XtempsMark } from './XtempsLogo';

export const DEFAULT_SIDEBAR_WIDTH = 380;
const MIN_SIDEBAR_WIDTH = 312;
const MAX_SIDEBAR_WIDTH = 560;

export function RoomSidebar({
  room,
  clockOffsetMs,
  peers,
  myPeerId,
  myDevice,
  connectionState,
  theme,
  textItems,
  revealedNotes,
  burn,
  width,
  onWidthChange,
  onToggleTheme,
  onOpenShare,
  onRenameDevice,
  onExtendTtl,
  onDestroyRoom,
  onToggleBurn,
  onSendText,
  onAttachFiles,
  onCopy,
  onDelete,
  onRevealBurnText,
  onDismissRevealedNote,
}: {
  room: RoomInfo;
  clockOffsetMs: number;
  peers: Peer[];
  myPeerId: string;
  myDevice: string;
  connectionState: 'connected' | 'reconnecting';
  theme: ResolvedTheme;
  textItems: RoomItem[];
  revealedNotes: RevealedBurnItem[];
  burn: boolean;
  width: number;
  onWidthChange: (width: number) => void;
  onToggleTheme: () => void;
  onOpenShare: () => void;
  onRenameDevice: (name: string) => void;
  onExtendTtl: () => Promise<void>;
  onDestroyRoom: () => Promise<boolean>;
  onToggleBurn: () => void;
  onSendText: (text: string, burn: boolean) => Promise<void>;
  onAttachFiles: () => void;
  onCopy: (text: string, label?: string) => void;
  onDelete: (id: string) => void;
  onRevealBurnText: (item: RoomItem) => Promise<string | null>;
  onDismissRevealedNote: (id: string) => void;
}) {
  const [resizing, setResizing] = useState(false);

  const startResize = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = width;
    setResizing(true);

    const onMove = (ev: PointerEvent) => {
      const delta = startX - ev.clientX;
      const maxAllowed = Math.min(MAX_SIDEBAR_WIDTH, Math.floor(window.innerWidth * 0.48));
      const next = Math.max(MIN_SIDEBAR_WIDTH, Math.min(maxAllowed, startWidth + delta));
      onWidthChange(next);
    };

    const onUp = () => {
      setResizing(false);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const usageRatio = room.maxSize > 0 ? Math.min(1, room.usedBytes / room.maxSize) : 0;
  const usageColor =
    usageRatio >= 0.9
      ? 'bg-[var(--accent)]'
      : usageRatio >= 0.75
        ? 'bg-[var(--warn)]'
        : 'bg-[var(--text-muted)]';

  return (
    <aside
      data-shatter
      style={{ width }}
      className="relative z-30 flex h-[100dvh] shrink-0 flex-col border-l border-[var(--border)] bg-[var(--bg-elevated)] backdrop-blur-md"
    >
      {/* Subtle left-edge drag resize handle */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize sidebar"
        title="Drag to resize · Double-click to reset"
        onPointerDown={startResize}
        onDoubleClick={() => onWidthChange(DEFAULT_SIDEBAR_WIDTH)}
        className="group/resize absolute inset-y-0 -left-[3px] z-40 w-[6px] cursor-col-resize select-none touch-none"
      >
        <div
          className={`mx-auto h-full w-[2px] transition-colors ${
            resizing
              ? 'bg-[var(--accent)]'
              : 'bg-transparent group-hover/resize:bg-[var(--accent)]/65'
          }`}
        />
      </div>

      {/* Top: logo, room name, connected devices & TTL */}
      <div className="shrink-0 border-b border-[var(--border)] px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <XtempsMark className="h-[19px] w-[19px] shrink-0 text-[var(--text)]" />
          <span className="h-4 w-px shrink-0 bg-[var(--border-strong)]" aria-hidden="true" />
          <h1 className="truncate font-mono text-[13px] font-medium tracking-tight text-[var(--text)]">
            {room.name}
          </h1>
          {room.readOnly && (
            <span
              title="Read-only room — downloads and previews only"
              className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]"
            >
              <Lock className="h-2.5 w-2.5" />
              <span>Read-only</span>
            </span>
          )}
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 text-xs text-[var(--text-muted)] tabular-nums">
          <div className="-ml-2">
            <PeerStack
              peers={peers}
              myPeerId={myPeerId}
              myDevice={myDevice}
              connectionState={connectionState}
              onRenameDevice={onRenameDevice}
              popoverAlign="left"
            />
          </div>

          {room.expiresAt !== null && (
            <TtlRing
              expiresAt={room.expiresAt}
              ttlMs={room.ttlMs}
              clockOffsetMs={clockOffsetMs}
              canExtend={!room.readOnly}
              onExtend={onExtendTtl}
            />
          )}
        </div>
      </div>

      {/* Middle: chat, links, syntax-highlighted snippets + composer */}
      <ChatStream
        textItems={textItems}
        revealedNotes={revealedNotes}
        myPeerId={myPeerId}
        readOnly={room.readOnly}
        burn={burn}
        onToggleBurn={onToggleBurn}
        onSendText={onSendText}
        onAttachFiles={onAttachFiles}
        onCopy={onCopy}
        onDelete={onDelete}
        onRevealBurnText={onRevealBurnText}
        onDismissRevealedNote={onDismissRevealedNote}
      />

      {/* Bottom: storage progress + theme, share, end room controls */}
      <div className="shrink-0 border-t border-[var(--border)] bg-[var(--surface-1)]/55 px-4 py-3">
        <div
          title={`Storage used: ${formatBytes(room.usedBytes)} of ${formatBytes(room.maxSize)}`}
        >
          <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
            <span>
              {formatBytes(room.usedBytes)} / {formatBytes(room.maxSize)}
            </span>
            {room.maxSize > 0 && (
              <span className="text-[10px] text-[var(--text-subtle)]">
                {Math.round(usageRatio * 100)}%
              </span>
            )}
          </div>
          <div className="mt-1.5 h-1 w-full overflow-hidden rounded-[1px] bg-[var(--surface-3)]">
            <span
              className={`block h-full transition-all duration-300 ${usageColor}`}
              style={{ width: `${Math.max(usageRatio * 100, room.usedBytes > 0 ? 4 : 0)}%` }}
            />
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)] active:scale-[0.97] cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={onOpenShare}
            className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[3px] border border-[var(--border-strong)] bg-[var(--surface-1)] px-3 text-xs font-medium text-[var(--text)] transition hover:border-[var(--text)]/40 hover:bg-[var(--surface-2)] active:scale-[0.98] cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span>Share</span>
          </button>

          {room.allowRemoteDestroy && (
            <EndRoomButton
              onDestroyRoom={onDestroyRoom}
              alwaysShowLabel
              className="h-8 flex-1 px-2.5"
            />
          )}
        </div>
      </div>
    </aside>
  );
}
