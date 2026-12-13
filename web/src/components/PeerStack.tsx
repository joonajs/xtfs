import { Globe, Laptop, Smartphone, Tablet, Terminal } from 'lucide-react';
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
  connectionState,
}: {
  peers: Peer[];
  myPeerId: string;
  connectionState: 'connected' | 'reconnecting';
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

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
          className="absolute left-0 md:left-auto md:right-0 top-full z-40 mt-1.5 w-60 rounded-[4px] bg-[var(--surface-1)] p-1.5 shadow-[var(--shadow-popover)]"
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
                      <span className="shrink-0 rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                        YOU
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
