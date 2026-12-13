import { Laptop, Smartphone, Tablet, Terminal, Globe } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Peer } from '../lib/types';

function DeviceIcon({ device }: { device: string }) {
  const lower = device.toLowerCase();
  if (lower.includes('iphone') || lower.includes('android')) {
    return <Smartphone className="h-3.5 w-3.5" />;
  }
  if (lower.includes('ipad')) {
    return <Tablet className="h-3.5 w-3.5" />;
  }
  if (lower.includes('terminal')) {
    return <Terminal className="h-3.5 w-3.5" />;
  }
  if (lower.includes('mac') || lower.includes('win') || lower.includes('linux')) {
    return <Laptop className="h-3.5 w-3.5" />;
  }
  return <Globe className="h-3.5 w-3.5" />;
}

export function PeerStack({
  peers,
  myPeerId,
}: {
  peers: Peer[];
  myPeerId: string;
}) {
  const visible = peers.slice(0, 4);
  const overflow = peers.length - visible.length;

  return (
    <div className="flex items-center gap-1.5" aria-label={`${peers.length} connected devices`}>
      <div className="flex -space-x-1.5">
        <AnimatePresence initial={false}>
          {visible.map((peer, idx) => {
            const isYou = peer.peerId === myPeerId;
            return (
              <motion.div
                key={peer.peerId}
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.6, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 440, damping: 28 }}
                style={{ zIndex: isYou ? 20 : visible.length - idx }}
                title={isYou ? `${peer.device} (You)` : peer.device}
                className={`relative flex h-7 w-7 items-center justify-center rounded-lg border bg-[var(--surface-2)] text-[var(--text-muted)] ring-2 ring-[var(--bg)] ${
                  isYou ? 'border-[var(--border-strong)] text-[var(--text)]' : 'border-[var(--border)]'
                }`}
              >
                <DeviceIcon device={peer.device} />
                {isYou && (
                  <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-[var(--live)] ring-2 ring-[var(--bg)]" />
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      {overflow > 0 && (
        <span className="rounded-md border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-[var(--text-muted)]">
          +{overflow}
        </span>
      )}
    </div>
  );
}
