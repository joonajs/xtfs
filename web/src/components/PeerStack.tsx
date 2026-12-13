import { Check, Globe, Laptop, Pencil, Smartphone, Tablet, Terminal, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Peer } from '../lib/types';

function DeviceIcon({ device }: { device: string }) {
  const lower = device.toLowerCase();
  if (lower.includes('iphone') || lower.includes('android')) {
    return <Smartphone className="h-3.5 w-3.5 shrink-0" />;
  }
  if (lower.includes('ipad')) {
    return <Tablet className="h-3.5 w-3.5 shrink-0" />;
  }
  if (lower.includes('terminal') || lower.includes('curl') || lower.includes('cli')) {
    return <Terminal className="h-3.5 w-3.5 shrink-0" />;
  }
  if (lower.includes('mac') || lower.includes('win') || lower.includes('linux')) {
    return <Laptop className="h-3.5 w-3.5 shrink-0" />;
  }
  return <Globe className="h-3.5 w-3.5 shrink-0" />;
}

export function PeerStack({
  peers,
  myPeerId,
  myDevice,
  connectionState,
  onRenameDevice,
  popoverAlign = 'responsive',
}: {
  peers: Peer[];
  myPeerId: string;
  myDevice: string;
  connectionState: 'connected' | 'reconnecting';
  onRenameDevice: (name: string) => void;
  popoverAlign?: 'left' | 'right' | 'responsive';
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(myDevice);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setEditing(false);
      return;
    }
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editing) {
          setEditing(false);
        } else {
          setOpen(false);
        }
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, editing]);

  useEffect(() => {
    if (editing) {
      setDraftName(myDevice);
      window.setTimeout(() => inputRef.current?.select(), 0);
    }
  }, [editing, myDevice]);

  const submitRename = () => {
    onRenameDevice(draftName);
    setEditing(false);
  };

  const count = peers.length;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="true"
        className="inline-flex h-7 items-center gap-1.5 rounded-[3px] px-2 text-xs text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
      >
        <span
          className={`h-1.5 w-1.5 rounded-[1px] ${
            connectionState === 'reconnecting'
              ? 'bg-[var(--warn)] animate-pulse'
              : 'bg-[var(--live)]'
          }`}
          aria-hidden="true"
        />
        <span className="tabular-nums">
          {connectionState === 'reconnecting'
            ? 'Reconnecting…'
            : `${count} ${count === 1 ? 'device' : 'devices'}`}
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Connected devices"
          className={`absolute top-full z-40 mt-1.5 w-64 rounded-[4px] bg-[var(--surface-1)] p-1.5 shadow-[var(--shadow-popover)] ${
            popoverAlign === 'left'
              ? 'left-0'
              : popoverAlign === 'right'
                ? 'right-0'
                : 'left-0 md:left-auto md:right-0'
          }`}
        >
          <div className="px-2 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-subtle)]">
            Connected ({count})
          </div>
          {peers.length === 0 ? (
            <p className="px-2 py-2 text-xs text-[var(--text-muted)]">No active connections</p>
          ) : (
            <ul className="space-y-0.5">
              {peers.map((peer) => {
                const isYou = peer.peerId === myPeerId;
                if (isYou && editing) {
                  return (
                    <li key={peer.peerId} className="px-1.5 py-1">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          submitRename();
                        }}
                        className="flex items-center gap-1"
                      >
                        <input
                          ref={inputRef}
                          type="text"
                          value={draftName}
                          maxLength={64}
                          onChange={(e) => setDraftName(e.target.value)}
                          placeholder="Device name (empty = auto)"
                          aria-label="Device nickname"
                          className="h-7 min-w-0 flex-1 rounded-[2px] border border-[var(--accent)]/70 bg-[var(--surface-2)] px-2 text-xs text-[var(--text)] focus:outline-none"
                        />
                        <button
                          type="submit"
                          aria-label="Save nickname"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] btn-accent cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditing(false)}
                          aria-label="Cancel rename"
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </form>
                    </li>
                  );
                }

                return (
                  <li
                    key={peer.peerId}
                    className="flex items-center justify-between gap-2 rounded-[3px] px-2 py-1.5 text-xs text-[var(--text)]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="text-[var(--text-muted)]">
                        <DeviceIcon device={peer.device} />
                      </span>
                      <span className="truncate">{peer.device}</span>
                    </span>
                    {isYou && (
                      <span className="flex shrink-0 items-center gap-1">
                        <span className="rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                          YOU
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditing(true)}
                          title="Rename your device"
                          aria-label="Rename your device"
                          className="flex h-6 w-6 items-center justify-center rounded-[2px] text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
