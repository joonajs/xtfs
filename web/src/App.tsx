import { useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { AsciiBurnBurst } from './components/AsciiExplosionCanvas';
import { AsciiStageCanvas } from './components/AsciiRadar';
import { Composer } from './components/Composer';
import { DropOverlay } from './components/DropOverlay';
import { EmptyState } from './components/EmptyState';
import { ItemGrid } from './components/ItemGrid';
import { PinGate } from './components/PinGate';
import { RoomClosed } from './components/RoomClosed';
import { ShareSheet } from './components/ShareSheet';
import { Toasts } from './components/Toasts';
import { TopBar } from './components/TopBar';
import { XtempsLoader, XtempsMark } from './components/XtempsLogo';
import { useTheme } from './lib/theme';
import { useRoom } from './lib/useRoom';

const MAX_FOLDER_FILES = 500;

async function readAllDirectoryEntries(
  reader: FileSystemDirectoryReader,
): Promise<FileSystemEntry[]> {
  const entries: FileSystemEntry[] = [];
  while (true) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => {
      reader.readEntries(resolve, reject);
    });
    if (batch.length === 0) break;
    entries.push(...batch);
  }
  return entries;
}

async function collectFilesFromEntry(
  entry: FileSystemEntry,
  prefix: string,
  out: File[],
): Promise<void> {
  if (out.length >= MAX_FOLDER_FILES) return;
  if (entry.isFile) {
    const fileEntry = entry as FileSystemFileEntry;
    const file = await new Promise<File | null>((resolve) => {
      fileEntry.file(
        (f) => resolve(f),
        () => resolve(null),
      );
    });
    if (!file) return;
    if (prefix) {
      const renamed = new File([file], `${prefix}/${file.name}`, {
        type: file.type,
        lastModified: file.lastModified,
      });
      out.push(renamed);
    } else {
      out.push(file);
    }
    return;
  }

  if (entry.isDirectory) {
    const dirEntry = entry as FileSystemDirectoryEntry;
    const reader = dirEntry.createReader();
    let children: FileSystemEntry[] = [];
    try {
      children = await readAllDirectoryEntries(reader);
    } catch {
      return;
    }
    const nextPrefix = prefix ? `${prefix}/${dirEntry.name}` : dirEntry.name;
    for (const child of children) {
      if (out.length >= MAX_FOLDER_FILES) break;
      await collectFilesFromEntry(child, nextPrefix, out);
    }
  }
}

export function App() {
  const { theme, toggleTheme } = useTheme();
  const {
    identity,
    status,
    connectionState,
    room,
    clockOffsetMs,
    items,
    peers,
    uploads,
    toasts,
    burnBursts,
    revealedNotes,
    loadState,
    unlockWithPin,
    renameDevice,
    sendText,
    uploadFiles,
    dismissUpload,
    removeItem,
    clearAll,
    extendTtl,
    revealBurnText,
    dismissRevealedNote,
    copyText,
    copyImage,
    pushToast,
    triggerRoomDestroy,
  } = useRoom();

  const [shareOpen, setShareOpen] = useState(false);
  const [burn, setBurn] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [radarHovered, setRadarHovered] = useState(false);

  const dragDepthRef = useRef(0);
  const internalDragRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const burnRef = useRef(burn);
  burnRef.current = burn;
  const shareOpenRef = useRef(shareOpen);
  shareOpenRef.current = shareOpen;
  const readOnly = Boolean(room?.readOnly);
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;

  useEffect(() => {
    if (status.kind === 'closed') {
      document.title = 'Room closed · xtfs';
    } else if (status.kind === 'ready' && room) {
      document.title = `${room.name} · xtfs`;
    } else {
      document.title = 'xtfs';
    }
  }, [status.kind, room]);

  useEffect(() => {
    if (status.kind !== 'ready') return;

    const hasExternalFiles = (e: DragEvent) =>
      !readOnlyRef.current &&
      !internalDragRef.current &&
      Boolean(e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('Files'));

    const resetDrag = () => {
      dragDepthRef.current = 0;
      setDragging(false);
    };

    const onDragStart = () => {
      internalDragRef.current = true;
    };

    const onDragEnd = () => {
      internalDragRef.current = false;
      resetDrag();
    };

    const onDragEnter = (e: DragEvent) => {
      if (!hasExternalFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setDragging(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!hasExternalFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };

    const onDragLeave = (e: DragEvent) => {
      if (!hasExternalFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setDragging(false);
      }
    };

    const onDrop = (e: DragEvent) => {
      if (internalDragRef.current) {
        internalDragRef.current = false;
        resetDrag();
        return;
      }
      if (!hasExternalFiles(e)) return;
      e.preventDefault();
      resetDrag();

      const dt = e.dataTransfer;
      if (!dt) return;

      const entries: FileSystemEntry[] = [];
      const fallbackFiles: File[] = [];

      if (dt.items && dt.items.length > 0) {
        for (const item of Array.from(dt.items)) {
          if (item.kind !== 'file') continue;
          const entry =
            typeof item.webkitGetAsEntry === 'function' ? item.webkitGetAsEntry() : null;
          if (entry) {
            entries.push(entry);
          } else {
            const file = item.getAsFile();
            if (file) fallbackFiles.push(file);
          }
        }
      } else if (dt.files && dt.files.length > 0) {
        fallbackFiles.push(...Array.from(dt.files));
      }

      const burnNow = burnRef.current;

      if (entries.length > 0) {
        void (async () => {
          const collected: File[] = [...fallbackFiles];
          const hadDirectory = entries.some((entry) => entry.isDirectory);
          for (const entry of entries) {
            await collectFilesFromEntry(entry, '', collected);
          }
          if (collected.length === 0) {
            if (hadDirectory) {
              pushToast('Dropped folder was empty', 'error');
            }
            return;
          }
          if (collected.length >= MAX_FOLDER_FILES) {
            pushToast(`Queued first ${MAX_FOLDER_FILES} files from folder`, 'default');
          }
          uploadFiles(collected, burnNow);
        })();
      } else if (fallbackFiles.length > 0) {
        uploadFiles(fallbackFiles, burnNow);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dragDepthRef.current > 0) {
        resetDrag();
      }
    };

    window.addEventListener('dragstart', onDragStart, true);
    window.addEventListener('dragend', onDragEnd, true);
    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    window.addEventListener('blur', onDragEnd);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('dragstart', onDragStart, true);
      window.removeEventListener('dragend', onDragEnd, true);
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('blur', onDragEnd);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [status.kind, uploadFiles, pushToast]);

  useEffect(() => {
    if (status.kind !== 'ready') return;

    const onPaste = (e: ClipboardEvent) => {
      if (shareOpenRef.current || readOnlyRef.current) return;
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

  const isEmpty = items.length === 0 && uploads.length === 0 && revealedNotes.length === 0;

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-[100dvh]">
        {status.kind === 'ready' && (
          <AsciiStageCanvas
            dimmed={!isEmpty}
            armed={!readOnly && burn}
            hovered={!readOnly && radarHovered}
            peerCount={peers.length}
          />
        )}

        <div className="relative z-10">
          {status.kind === 'loading' && (
            <div className="flex min-h-[100dvh] items-center justify-center">
              <XtempsLoader className="h-6 w-6 text-[var(--text-muted)]" />
            </div>
          )}

          {status.kind === 'unauthorized' && (
            <PinGate pinEnabled={status.pinEnabled} onSubmitPin={unlockWithPin} />
          )}

          {status.kind === 'error' && (
            <div className="flex min-h-[100dvh] items-center justify-center p-4">
              <div className="w-full max-w-sm rounded-[4px] card-surface p-8 text-center">
                <XtempsMark className="mx-auto h-7 w-7 text-[var(--text-muted)]" />
                <h1 className="mt-5 text-base font-medium text-[var(--text)]">
                  Could not connect
                </h1>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                  {status.message}
                </p>
                <button
                  type="button"
                  onClick={() => void loadState()}
                  className="mt-5 inline-flex h-8 items-center gap-1.5 rounded-[3px] btn-accent px-3.5 text-xs font-medium transition active:scale-[0.98] cursor-pointer"
                >
                  <RotateCw className="h-3.5 w-3.5" />
                  <span>Try again</span>
                </button>
              </div>
            </div>
          )}

          {status.kind === 'closed' && <RoomClosed shatterRects={status.shatterRects} />}

          {status.kind === 'ready' && room && (
            <>
              <TopBar
                room={room}
                clockOffsetMs={clockOffsetMs}
                peers={peers}
                myPeerId={identity.peerId}
                myDevice={identity.device}
                connectionState={connectionState}
                theme={theme}
                onToggleTheme={toggleTheme}
                onOpenShare={() => setShareOpen(true)}
                onRenameDevice={renameDevice}
                onExtendTtl={() => extendTtl(900)}
                onDestroyRoom={triggerRoomDestroy}
              />

              <main
                className={`mx-auto max-w-6xl px-4 pt-5 sm:px-6 sm:pt-7 ${
                  readOnly ? 'pb-16' : 'pb-36'
                }`}
              >
                {isEmpty ? (
                  <EmptyState
                    armed={burn}
                    readOnly={readOnly}
                    onHoverChange={setRadarHovered}
                    onPickFiles={() => fileInputRef.current?.click()}
                  />
                ) : (
                  <ItemGrid
                    roomName={room.name}
                    items={items}
                    uploads={uploads}
                    revealedNotes={revealedNotes}
                    readOnly={readOnly}
                    onDelete={removeItem}
                    onClearAll={clearAll}
                    onCopy={copyText}
                    onCopyImage={copyImage}
                    onDismissUpload={dismissUpload}
                    onRevealBurnText={revealBurnText}
                    onDismissRevealedNote={dismissRevealedNote}
                  />
                )}
              </main>

              {!readOnly && (
                <Composer
                  burn={burn}
                  onToggleBurn={() => setBurn((b) => !b)}
                  onSendText={sendText}
                  onUploadFiles={uploadFiles}
                  fileInputRef={fileInputRef}
                />
              )}

              <ShareSheet
                open={shareOpen}
                roomName={room.name}
                onClose={() => setShareOpen(false)}
                onCopyLink={(url) => void copyText(url, 'Invite link copied')}
              />

              <DropOverlay visible={dragging && !readOnly} burn={burn} />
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
