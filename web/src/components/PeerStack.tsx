import { Laptop, Smartphone, Tablet, Terminal, Globe } from 'lucide-react';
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
  const visible = peers.slice(0, 3);
  const overflow = peers.length - visible.length;

  return (
    <div
      className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]"
      aria-label={`${peers.length} connected devices`}
    >
      <div className="flex items-center gap-1">
        {visible.map((peer) => {
          const isYou = peer.peerId === myPeerId;
          return (
            <span
              key={peer.peerId}
              title={isYou ? `${peer.device} (You)` : peer.device}
              className={`inline-flex h-6 w-6 items-center justify-center rounded-md ${
                isYou ? 'text-[var(--text)]' : 'text-[var(--text-subtle)]'
              }`}
            >
              <DeviceIcon device={peer.device} />
            </span>
          );
        })}
      </div>
      {overflow > 0 && (
        <span className="tabular-nums text-[var(--text-subtle)]">+{overflow}</span>
      )}
    </div>
  );
}
