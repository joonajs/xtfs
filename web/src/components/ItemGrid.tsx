import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { RoomItem, UploadTask } from '../lib/types';
import { FileCard } from './cards/FileCard';
import { ImageCard } from './cards/ImageCard';
import { MediaCard } from './cards/MediaCard';
import { TextCard } from './cards/TextCard';
import { UploadingCard } from './cards/UploadingCard';

function isImageMime(mime: string): boolean {
  const base = (mime.split(';')[0] ?? '').trim().toLowerCase();
  return (
    base === 'image/png' ||
    base === 'image/jpeg' ||
    base === 'image/gif' ||
    base === 'image/webp' ||
    base === 'image/avif'
  );
}

function isMediaMime(mime: string): boolean {
  const base = (mime.split(';')[0] ?? '').trim().toLowerCase();
  return base === 'video/mp4' || base === 'video/webm' || base.startsWith('audio/');
}

export function ItemGrid({
  items,
  uploads,
  burnedIds,
  revealedBurnText,
  onDelete,
  onCopy,
  onDismissUpload,
  onRevealBurnText,
}: {
  items: RoomItem[];
  uploads: UploadTask[];
  burnedIds: Set<string>;
  revealedBurnText: Record<string, string>;
  onDelete: (id: string) => void;
  onCopy: (text: string, label?: string) => void;
  onDismissUpload: (tempId: string) => void;
  onRevealBurnText: (id: string) => Promise<string | null>;
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="columns-1 gap-4 sm:columns-2 lg:columns-3 2xl:columns-4">
      <AnimatePresence mode="popLayout">
        {uploads.map((task) => (
          <motion.div
            key={task.tempId}
            layout
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="mb-4 break-inside-avoid"
          >
            <UploadingCard task={task} onDismiss={onDismissUpload} />
          </motion.div>
        ))}

        {items.map((item) => {
          const isBurned = burnedIds.has(item.id) || item.burn;
          return (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: 10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                isBurned
                  ? {
                      opacity: 0,
                      scale: 0.92,
                      filter: 'blur(6px)',
                      transition: { duration: 0.24, ease: 'easeOut' },
                    }
                  : {
                      opacity: 0,
                      scale: 0.95,
                      transition: { duration: 0.16 },
                    }
              }
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="mb-4 break-inside-avoid"
            >
              {item.kind === 'text' ? (
                <TextCard
                  item={item}
                  nowMs={nowMs}
                  revealedText={revealedBurnText[item.id]}
                  onCopy={onCopy}
                  onDelete={onDelete}
                  onRevealBurnText={onRevealBurnText}
                />
              ) : isImageMime(item.mime) ? (
                <ImageCard item={item} nowMs={nowMs} onDelete={onDelete} />
              ) : isMediaMime(item.mime) ? (
                <MediaCard item={item} nowMs={nowMs} onDelete={onDelete} />
              ) : (
                <FileCard item={item} nowMs={nowMs} onDelete={onDelete} />
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
