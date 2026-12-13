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

const AVATAR_TONES = [
  'from-[#7c5cff]/25 to-[#5b8cff]/25 text-[#b4a5ff] border-[#7c5cff]/35',
  'from-[#2bd576]/20 to-[#16a34a]/20 text-[#6ee7a8] border-[#2bd576]/30',
  'from-[#f59e0b]/20 to-[#f97316]/20 text-[#fcd34d] border-[#f59e0b]/30',
  'from-[#06b6d4]/20 to-[#3b82f6]/20 text-[#67e8f9] border-[#06b6d4]/30',
  'from-[#ec4899]/20 to-[#8b5cf6]/20 text-[#f9a8d4] border-[#ec4899]/30',
];

function toneForPeer(peerId: string): string {
  let hash = 0;
  for (let i = 0; i < peerId.length; i++) {
    hash = (hash * 31 + peerId.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length]!;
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
    <div className="flex items-center" aria-label={`${peers.length} connected devices`}>
      <div className="flex -space-x-2">
        <AnimatePresence initial={false}>
          {visible.map((peer, idx) => {
            const isYou = peer.peerId === myPeerId;
            return (
              <motion.div
                key={peer.peerId}
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.5, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                style={{ zIndex: isYou ? 20 : visible.length - idx }}
                title={isYou ? `${peer.device} (You)` : peer.device}
                className={`relative flex h-7 w-7 items-center justify-center rounded-full border bg-gradient-to-br backdrop-blur-sm ${toneForPeer(
                  peer.peerId,
                )} ring-2 ring-[var(--bg)]`}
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
        <span className="ml-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
          +{overflow}
        </span>
      )}
    </div>
  );
}
