import { useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { AsciiBurnBurst } from './components/AsciiExplosionCanvas';
import { Composer } from './components/Composer';
import { DropOverlay } from './components/DropOverlay';
import { EmptyState } from './components/EmptyState';
import { ItemGrid } from './components/ItemGrid';
import { PeerStack } from './components/PeerStack';
import { PinGate } from './components/PinGate';
import { RoomClosed } from './components/RoomClosed';
import { ShareSheet } from './components/ShareSheet';
import { Toasts } from './components/Toasts';
import { TopBar } from './components/TopBar';
import { useRoom } from './lib/useRoom';

export function App() {
  const {
    identity,
    status,
    room,
    items,
    peers,
    uploads,
    toasts,
    burnedIds,
    burnBursts,
    revealedBurnText,
    unlockWithPin,
    sendText,
    uploadFiles,
    dismissUpload,
    removeItem,
    revealBurnText,
    copyText,
    triggerRoomDestroy,
  } = useRoom();

  const [shareOpen, setShareOpen] = useState(false);
  const [burn, setBurn] = useState(false);
  const [dragging, setDragging] = useState(false);

  const dragDepthRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const burnRef = useRef(burn);
  burnRef.current = burn;

  useEffect(() => {
    if (status.kind !== 'ready') return;

    const hasFiles = (e: DragEvent) =>
      Boolean(e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('Files'));

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setDragging(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };

    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setDragging(false);
      }
    };

    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setDragging(false);
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        uploadFiles(e.dataTransfer.files, burnRef.current);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [status.kind, uploadFiles]);

  useEffect(() => {
    if (status.kind !== 'ready') return;

    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLInputElement ||
        Boolean(target?.isContentEditable);

      const files = e.clipboardData?.files;
      if (files && files.length > 0) {
        e.preventDefault();
        uploadFiles(files, burnRef.current);
        return;
      }

      if (inInput) return;

      const text = e.clipboardData?.getData('text/plain');
      if (text && text.trim()) {
        e.preventDefault();
        void sendText(text, burnRef.current);
      }
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [status.kind, uploadFiles, sendText]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-[100dvh]">
        {/* Architectural dot matrix + horizon light + film grain */}
        <div className="tech-grid pointer-events-none fixed inset-0 z-0" aria-hidden="true" />
        <div className="horizon-glow pointer-events-none fixed inset-0 z-0" aria-hidden="true" />
        <div className="grain-overlay pointer-events-none fixed inset-0 z-0" aria-hidden="true" />

        <div className="relative z-10">
          {status.kind === 'loading' && (
            <div className="flex min-h-[100dvh] items-center justify-center">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--text)]" />
            </div>
          )}

          {status.kind === 'unauthorized' && (
            <PinGate pinEnabled={status.pinEnabled} onSubmitPin={unlockWithPin} />
          )}

          {status.kind === 'closed' && <RoomClosed shatterRects={status.shatterRects} />}

          {status.kind === 'ready' && room && (
            <>
              <TopBar
                room={room}
                peers={peers}
                myPeerId={identity.peerId}
                onOpenShare={() => setShareOpen(true)}
                onDestroyRoom={() => void triggerRoomDestroy()}
              />

              {peers.length > 0 && (
                <div className="mx-auto flex max-w-6xl items-center justify-between px-4 pt-3 sm:hidden">
                  <PeerStack peers={peers} myPeerId={identity.peerId} />
                  <span className="font-mono text-[10px] uppercase tracking-wider tabular-nums text-[var(--text-muted)]">
                    {peers.length} {peers.length === 1 ? 'peer' : 'peers'}
                  </span>
                </div>
              )}

              <main className="mx-auto max-w-6xl px-4 pb-36 pt-5 sm:px-6 sm:pt-7">
                {items.length === 0 && uploads.length === 0 ? (
                  <EmptyState
                    armed={burn}
                    onPickFiles={() => fileInputRef.current?.click()}
                  />
                ) : (
                  <ItemGrid
                    items={items}
                    uploads={uploads}
                    burnedIds={burnedIds}
                    revealedBurnText={revealedBurnText}
                    onDelete={removeItem}
                    onCopy={copyText}
                    onDismissUpload={dismissUpload}
                    onRevealBurnText={revealBurnText}
                  />
                )}
              </main>

              <Composer
                burn={burn}
                onToggleBurn={() => setBurn((b) => !b)}
                onSendText={sendText}
                onUploadFiles={uploadFiles}
                fileInputRef={fileInputRef}
              />

              <ShareSheet
                open={shareOpen}
                roomName={room.name}
                onClose={() => setShareOpen(false)}
                onCopyLink={(url) => void copyText(url, 'Invite link copied')}
              />

              <DropOverlay visible={dragging} burn={burn} />
              <AsciiBurnBurst bursts={burnBursts} />
              <Toasts toasts={toasts} />
            </>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}

export default App;
