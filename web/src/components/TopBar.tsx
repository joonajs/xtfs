import { LayoutGrid, Lock, MessageSquareCode, Moon, QrCode, Sun } from 'lucide-react';
import { formatBytes } from '../lib/format';
import type { ResolvedTheme } from '../lib/theme';
import type { Peer, RoomInfo } from '../lib/types';
import { EndRoomButton } from './EndRoomButton';
import { PeerStack } from './PeerStack';
import { TtlRing } from './TtlRing';
import { XtempsMark } from './XtempsLogo';

export type MobileTab = 'files' | 'chat';

export function TopBar({
  room,
  clockOffsetMs,
  peers,
  myPeerId,
  myDevice,
  connectionState,
  theme,
  activeTab,
  filesCount = 0,
  chatCount = 0,
  filesUnread = false,
  chatUnread = false,
  onChangeTab,
  onToggleTheme,
  onOpenShare,
  onRenameDevice,
  onExtendTtl,
  onDestroyRoom,
}: {
  room: RoomInfo;
  clockOffsetMs: number;
  peers: Peer[];
  myPeerId: string;
  myDevice: string;
  connectionState: 'connected' | 'reconnecting';
  theme: ResolvedTheme;
  activeTab?: MobileTab;
  filesCount?: number;
  chatCount?: number;
  filesUnread?: boolean;
  chatUnread?: boolean;
  onChangeTab?: (tab: MobileTab) => void;
  onToggleTheme: () => void;
  onOpenShare: () => void;
  onRenameDevice: (name: string) => void;
  onExtendTtl: () => Promise<void>;
  onDestroyRoom: () => Promise<boolean>;
}) {
  const usageRatio = room.maxSize > 0 ? Math.min(1, room.usedBytes / room.maxSize) : 0;
  const usageColor =
    usageRatio >= 0.9
      ? 'bg-[var(--accent)]'
      : usageRatio >= 0.75
        ? 'bg-[var(--warn)]'
        : 'bg-[var(--text-muted)]';

  return (
    <header
      data-shatter
      className="sticky top-0 z-30 shrink-0 border-b border-[var(--border)] bg-[var(--bg-elevated)] backdrop-blur-md"
    >
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <XtempsMark className="h-[19px] w-[19px] shrink-0 text-[var(--text)]" />
          <span className="h-4 w-px shrink-0 bg-[var(--border-strong)]" aria-hidden="true" />
          <h1 className="truncate font-mono text-xs font-medium tracking-tight text-[var(--text)] sm:text-[13px]">
            {room.name}
          </h1>
          {room.readOnly && (
            <span
              title="Read-only room — downloads and previews only"
              className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]"
            >
              <Lock className="h-2.5 w-2.5" />
              <span className="hidden sm:inline">Read-only</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="hidden md:flex items-center gap-2 pr-1 text-xs text-[var(--text-muted)] tabular-nums">
            <PeerStack
              peers={peers}
              myPeerId={myPeerId}
              myDevice={myDevice}
              connectionState={connectionState}
              onRenameDevice={onRenameDevice}
            />

            {room.expiresAt !== null && (
              <>
                <span className="text-[var(--text-subtle)]" aria-hidden="true">
                  ·
                </span>
                <TtlRing
                  expiresAt={room.expiresAt}
                  ttlMs={room.ttlMs}
                  clockOffsetMs={clockOffsetMs}
                  canExtend={!room.readOnly}
                  onExtend={onExtendTtl}
                />
              </>
            )}

            <span className="text-[var(--text-subtle)]" aria-hidden="true">
              ·
            </span>

            <span
              className="inline-flex items-center gap-2 font-mono text-[11px]"
              title={`Storage used: ${formatBytes(room.usedBytes)} of ${formatBytes(room.maxSize)}`}
            >
              <span>
                {formatBytes(room.usedBytes)} / {formatBytes(room.maxSize)}
              </span>
              <span className="h-1 w-8 overflow-hidden bg-[var(--surface-3)]">
                <span
                  className={`block h-full transition-all duration-300 ${usageColor}`}
                  style={{ width: `${Math.max(usageRatio * 100, room.usedBytes > 0 ? 4 : 0)}%` }}
                />
              </span>
            </span>

            <span className="ml-1 h-4 w-px bg-[var(--border)]" aria-hidden="true" />
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-9 w-9 sm:h-8 sm:w-8 items-center justify-center rounded-[3px] border border-[var(--border)] bg-[var(--surface-1)] text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)] active:scale-[0.97] cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={onOpenShare}
            className="inline-flex h-9 sm:h-8 items-center gap-1.5 rounded-[3px] border border-[var(--border-strong)] bg-[var(--surface-1)] px-3 text-xs font-medium text-[var(--text)] transition hover:border-[var(--text)]/40 hover:bg-[var(--surface-2)] active:scale-[0.98] cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            <span>Share</span>
          </button>

          {room.allowRemoteDestroy && (
            <EndRoomButton
              onDestroyRoom={onDestroyRoom}
              className="h-9 sm:h-8 min-w-[36px] sm:min-w-0 px-2.5 sm:px-3"
            />
          )}
        </div>
      </div>

      {/* Compact mobile status bar so peers, TTL, and storage are always visible */}
      <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] px-4 py-1.5 text-xs text-[var(--text-muted)] tabular-nums md:hidden">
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

        <div className="flex items-center gap-2 font-mono text-[11px]">
          {room.expiresAt !== null && (
            <TtlRing
              expiresAt={room.expiresAt}
              ttlMs={room.ttlMs}
              clockOffsetMs={clockOffsetMs}
              canExtend={!room.readOnly}
              onExtend={onExtendTtl}
            />
          )}
          <span
            className="inline-flex items-center gap-1.5"
            title={`Storage used: ${formatBytes(room.usedBytes)} of ${formatBytes(room.maxSize)}`}
          >
            <span>
              {formatBytes(room.usedBytes)} / {formatBytes(room.maxSize)}
            </span>
            <span className="h-1 w-7 overflow-hidden bg-[var(--surface-3)]">
              <span
                className={`block h-full transition-all duration-300 ${usageColor}`}
                style={{ width: `${Math.max(usageRatio * 100, room.usedBytes > 0 ? 4 : 0)}%` }}
              />
            </span>
          </span>
        </div>
      </div>

      {activeTab && onChangeTab && (
        <div
          role="tablist"
          aria-label="Room views"
          className="grid grid-cols-2 border-t border-[var(--border)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'files'}
            onClick={() => onChangeTab('files')}
            className={`relative flex h-10 items-center justify-center gap-2 text-xs font-medium transition cursor-pointer ${
              activeTab === 'files'
                ? 'text-[var(--text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>Files</span>
            <span className="font-mono text-[10px] tabular-nums text-[var(--text-subtle)]">
              {filesCount}
            </span>
            {filesUnread && activeTab !== 'files' && (
              <span
                aria-label="New files"
                className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
              />
            )}
            {activeTab === 'files' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--accent)]"
              />
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'chat'}
            onClick={() => onChangeTab('chat')}
            className={`relative flex h-10 items-center justify-center gap-2 border-l border-[var(--border)] text-xs font-medium transition cursor-pointer ${
              activeTab === 'chat'
                ? 'text-[var(--text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text)]'
            }`}
          >
            <MessageSquareCode className="h-3.5 w-3.5" />
            <span>Chat</span>
            <span className="font-mono text-[10px] tabular-nums text-[var(--text-subtle)]">
              {chatCount}
            </span>
            {chatUnread && activeTab !== 'chat' && (
              <span
                aria-label="New messages"
                className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
              />
            )}
            {activeTab === 'chat' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--accent)]"
              />
            )}
          </button>
        </div>
      )}
    </header>
  );
}
