import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Flame, RotateCw, Upload } from 'lucide-react';
import { MotionConfig } from 'motion/react';
import { AsciiBurnBurst } from './components/AsciiExplosionCanvas';
import { AsciiStageCanvas } from './components/AsciiRadar';
import { ChatStream } from './components/ChatStream';
import { DropOverlay } from './components/DropOverlay';
import { EmptyState } from './components/EmptyState';
import { ItemGrid } from './components/ItemGrid';
import { PinGate } from './components/PinGate';
import { ProgressiveTopBlur } from './components/ProgressiveTopBlur';
import { RoomClosed } from './components/RoomClosed';
import { DEFAULT_SIDEBAR_WIDTH, RoomSidebar } from './components/RoomSidebar';
import { ShareSheet } from './components/ShareSheet';
import { Toasts } from './components/Toasts';
import { TopBar, type MobileTab } from './components/TopBar';
import { ViewModeToggle, type ViewMode } from './components/ViewModeToggle';
import { XtempsLoader, XtempsMark } from './components/XtempsLogo';
import { joinFolderPath } from './lib/folders';
import { useTheme } from './lib/theme';
import { useMediaQuery } from './lib/useMediaQuery';
import { useRoom } from './lib/useRoom';

const MAX_FOLDER_FILES = 500;
const SIDEBAR_WIDTH_KEY = 'xtfs:sidebar-width';
const VIEW_MODE_KEY = 'xtfs:view-mode';

function loadViewMode(): ViewMode {
  if (typeof window === 'undefined') return 'rows';
  try {
    const raw = window.localStorage.getItem(VIEW_MODE_KEY);
    if (raw === 'grid' || raw === 'rows') return raw;
  } catch {
    // ignore storage failures
  }
  return 'rows';
}

function loadSidebarWidth(): number {
  if (typeof window === 'undefined') return DEFAULT_SIDEBAR_WIDTH;
  try {
    const raw = window.localStorage.getItem(SIDEBAR_WIDTH_KEY);
    if (!raw) return DEFAULT_SIDEBAR_WIDTH;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 312 && parsed <= 560) {
      return parsed;
    }
  } catch {
    // ignore storage failures
  }
  return DEFAULT_SIDEBAR_WIDTH;
}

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
      const renamed = new File([file], joinFolderPath(prefix, file.name), {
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
    const nextPrefix = joinFolderPath(prefix, dirEntry.name);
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
    removeItems,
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
  const [sidebarWidth, setSidebarWidth] = useState<number>(loadSidebarWidth);
  const [viewMode, setViewMode] = useState<ViewMode>(loadViewMode);
  const [mobileTab, setMobileTab] = useState<MobileTab>('files');
  const [filesUnread, setFilesUnread] = useState(false);
  const [chatUnread, setChatUnread] = useState(false);
  const [filesScrolled, setFilesScrolled] = useState(false);
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  const handleViewModeChange = useCallback((nextMode: ViewMode) => {
    setViewMode(nextMode);
    try {
      window.localStorage.setItem(VIEW_MODE_KEY, nextMode);
    } catch {
      // ignore storage failures
    }
  }, []);

  const handleSidebarWidthChange = useCallback((nextWidth: number) => {
    setSidebarWidth(nextWidth);
    try {
      window.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(Math.round(nextWidth)));
    } catch {
      // ignore storage failures
    }
  }, []);

  const handleMobileTabChange = useCallback((tab: MobileTab) => {
    setMobileTab(tab);
    if (tab === 'files') setFilesUnread(false);
    if (tab === 'chat') setChatUnread(false);
  }, []);

  const isDesktopRef = useRef(isDesktop);
  isDesktopRef.current = isDesktop;
  const mobileTabRef = useRef(mobileTab);
  mobileTabRef.current = mobileTab;
  const didPickMobileTabRef = useRef(false);
  const seenFileIdsRef = useRef<Set<string> | null>(null);
  const seenTextIdsRef = useRef<Set<string> | null>(null);

  const handleUploadFiles = useCallback(
    (files: FileList | File[], burnNow: boolean) => {
      uploadFiles(files, burnNow);
      if (!isDesktopRef.current) {
        setMobileTab('files');
        setFilesUnread(false);
      }
    },
    [uploadFiles],
  );

  const handleFileInputChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (files && files.length > 0) {
        handleUploadFiles(files, burnRef.current);
      }
      e.target.value = '';
    },
    [handleUploadFiles],
  );

  const openFilePicker = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const openFolderPicker = useCallback(() => {
    folderInputRef.current?.click();
  }, []);

  const handleFolderInputChange = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (files && files.length > 0) {
        const collected: File[] = [];
        const list = Array.from(files);
        for (const f of list) {
          if (collected.length >= MAX_FOLDER_FILES) break;
          const relPath = (f as File & { webkitRelativePath?: string }).webkitRelativePath;
          if (relPath && relPath.includes('/')) {
            const segments = relPath.split('/').filter(Boolean);
            const filename = segments.pop() ?? f.name;
            const prefix = segments.reduce((acc, seg) => joinFolderPath(acc, seg), '');
            collected.push(
              new File([f], joinFolderPath(prefix, filename), {
                type: f.type,
                lastModified: f.lastModified,
              }),
            );
          } else {
            collected.push(f);
          }
        }
        if (list.length > MAX_FOLDER_FILES) {
          pushToast(`Queued first ${MAX_FOLDER_FILES} files from folder`, 'default');
        }
        if (collected.length > 0) {
          handleUploadFiles(collected, burnRef.current);
        }
      }
      e.target.value = '';
    },
    [handleUploadFiles, pushToast],
  );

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
          handleUploadFiles(collected, burnNow);
        })();
      } else if (fallbackFiles.length > 0) {
        handleUploadFiles(fallbackFiles, burnNow);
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
  }, [status.kind, handleUploadFiles, pushToast]);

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
        handleUploadFiles(files, burnRef.current);
        return;
      }

      if (inInput) return;

      const text = e.clipboardData?.getData('text/plain');
      if (text && text.trim()) {
        e.preventDefault();
        if (!isDesktopRef.current) {
          setMobileTab('chat');
          setChatUnread(false);
        }
        void sendText(text, burnRef.current);
      }
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [status.kind, handleUploadFiles, sendText]);

  const fileItems = useMemo(() => items.filter((item) => item.kind !== 'text'), [items]);
  const textItems = useMemo(() => items.filter((item) => item.kind === 'text'), [items]);

  // Smart default mobile tab on first load: open Chat if there are only notes/code and no files
  useEffect(() => {
    if (status.kind !== 'ready' || didPickMobileTabRef.current) return;
    didPickMobileTabRef.current = true;
    if (
      fileItems.length === 0 &&
      uploads.length === 0 &&
      (textItems.length > 0 || revealedNotes.length > 0)
    ) {
      setMobileTab('chat');
    }
  }, [status.kind, fileItems.length, uploads.length, textItems.length, revealedNotes.length]);

  // Track unread badges for the inactive mobile tab
  useEffect(() => {
    if (status.kind !== 'ready') return;
    const currentFileIds = new Set(fileItems.map((i) => i.id));
    const currentTextIds = new Set(textItems.map((i) => i.id));

    if (seenFileIdsRef.current && seenTextIdsRef.current) {
      if (!isDesktopRef.current) {
        let hasNewFile = false;
        for (const id of currentFileIds) {
          if (!seenFileIdsRef.current.has(id)) {
            hasNewFile = true;
            break;
          }
        }
        let hasNewText = false;
        for (const id of currentTextIds) {
          if (!seenTextIdsRef.current.has(id)) {
            hasNewText = true;
            break;
          }
        }
        if (hasNewFile && mobileTabRef.current !== 'files') {
          setFilesUnread(true);
        }
        if (hasNewText && mobileTabRef.current !== 'chat') {
          setChatUnread(true);
        }
      }
    }

    seenFileIdsRef.current = currentFileIds;
    seenTextIdsRef.current = currentTextIds;
  }, [status.kind, fileItems, textItems]);

  useEffect(() => {
    if (isDesktop) {
      setFilesUnread(false);
      setChatUnread(false);
    }
  }, [isDesktop]);

  const isFilesEmpty = fileItems.length === 0 && uploads.length === 0;
  const showRadar = isDesktop ? isFilesEmpty : mobileTab === 'files' && isFilesEmpty;

  useEffect(() => {
    if (isFilesEmpty || (!isDesktop && mobileTab !== 'files')) {
      setFilesScrolled(false);
    }
  }, [isFilesEmpty, isDesktop, mobileTab]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-[100dvh]">
        {status.kind === 'ready' && (
          <AsciiStageCanvas
            dimmed={!showRadar}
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
              {!readOnly && (
                <>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={handleFileInputChange}
                  />
                  <input
                    ref={folderInputRef}
                    type="file"
                    multiple
                    {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                    className="hidden"
                    onChange={handleFolderInputChange}
                  />
                </>
              )}

              {isDesktop ? (
                <div className="flex h-[100dvh] overflow-hidden">
                  <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
                    <ProgressiveTopBlur visible={filesScrolled} heightClass="h-12" />
                    <main
                      onScroll={(e) => setFilesScrolled(e.currentTarget.scrollTop > 4)}
                      className="code-scroll min-h-0 flex-1 overflow-y-auto"
                    >
                      {isFilesEmpty ? (
                        <div className="flex min-h-full items-center justify-center px-6 py-8">
                          <EmptyState
                            armed={burn}
                            readOnly={readOnly}
                            onHoverChange={setRadarHovered}
                            onPickFiles={openFilePicker}
                          />
                        </div>
                      ) : (
                        <div className="mx-auto max-w-6xl px-6 pt-7 pb-20">
                          <ItemGrid
                            roomName={room.name}
                            items={fileItems}
                            uploads={uploads}
                            revealedNotes={[]}
                            readOnly={readOnly}
                            filesOnly
                            viewMode={viewMode}
                            rightOffsetPx={sidebarWidth}
                            myPeerId={identity.peerId}
                            onPickFiles={openFilePicker}
                            onPickFolder={openFolderPicker}
                            onDelete={removeItem}
                            onDeleteMany={removeItems}
                            onClearAll={clearAll}
                            onCopy={copyText}
                            onCopyImage={copyImage}
                            onDismissUpload={dismissUpload}
                            onRevealBurnText={revealBurnText}
                            onDismissRevealedNote={dismissRevealedNote}
                            onNotify={pushToast}
                          />
                        </div>
                      )}
                    </main>

                    <div data-shatter className="fixed bottom-5 left-5 z-30">
                      <ViewModeToggle
                        value={viewMode}
                        onChange={handleViewModeChange}
                        className="shadow-[var(--shadow-popover)]"
                      />
                    </div>
                  </div>

                  <RoomSidebar
                    room={room}
                    clockOffsetMs={clockOffsetMs}
                    peers={peers}
                    myPeerId={identity.peerId}
                    myDevice={identity.device}
                    connectionState={connectionState}
                    theme={theme}
                    textItems={textItems}
                    revealedNotes={revealedNotes}
                    burn={burn}
                    width={sidebarWidth}
                    onWidthChange={handleSidebarWidthChange}
                    onToggleTheme={toggleTheme}
                    onOpenShare={() => setShareOpen(true)}
                    onRenameDevice={renameDevice}
                    onExtendTtl={() => extendTtl(900)}
                    onDestroyRoom={triggerRoomDestroy}
                    onToggleBurn={() => setBurn((b) => !b)}
                    onSendText={sendText}
                    onAttachFiles={openFilePicker}
                    onCopy={copyText}
                    onDelete={removeItem}
                    onRevealBurnText={revealBurnText}
                    onDismissRevealedNote={dismissRevealedNote}
                  />
                </div>
              ) : (
                <div className="flex h-[100dvh] flex-col overflow-hidden">
                  <TopBar
                    room={room}
                    clockOffsetMs={clockOffsetMs}
                    peers={peers}
                    myPeerId={identity.peerId}
                    myDevice={identity.device}
                    connectionState={connectionState}
                    theme={theme}
                    activeTab={mobileTab}
                    filesCount={fileItems.length + uploads.length}
                    chatCount={textItems.length + revealedNotes.length}
                    filesUnread={filesUnread}
                    chatUnread={chatUnread}
                    onChangeTab={handleMobileTabChange}
                    onToggleTheme={toggleTheme}
                    onOpenShare={() => setShareOpen(true)}
                    onRenameDevice={renameDevice}
                    onExtendTtl={() => extendTtl(900)}
                    onDestroyRoom={triggerRoomDestroy}
                  />

                  {mobileTab === 'files' ? (
                    <>
                      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
                        <ProgressiveTopBlur visible={filesScrolled} heightClass="h-9" />
                        <main
                          onScroll={(e) => setFilesScrolled(e.currentTarget.scrollTop > 4)}
                          className="code-scroll min-h-0 flex-1 overflow-y-auto"
                        >
                          {isFilesEmpty ? (
                            <div className="flex min-h-full items-center justify-center px-4 py-6">
                              <EmptyState
                                armed={burn}
                                readOnly={readOnly}
                                onHoverChange={setRadarHovered}
                                onPickFiles={openFilePicker}
                                onToggleBurn={!readOnly ? () => setBurn((b) => !b) : undefined}
                              />
                            </div>
                          ) : (
                            <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6">
                              <ItemGrid
                                roomName={room.name}
                                items={fileItems}
                                uploads={uploads}
                                revealedNotes={[]}
                                readOnly={readOnly}
                                filesOnly
                                viewMode={viewMode}
                                myPeerId={identity.peerId}
                                onDelete={removeItem}
                                onDeleteMany={removeItems}
                                onClearAll={clearAll}
                                onCopy={copyText}
                                onCopyImage={copyImage}
                                onDismissUpload={dismissUpload}
                                onRevealBurnText={revealBurnText}
                                onDismissRevealedNote={dismissRevealedNote}
                                onNotify={pushToast}
                              />
                            </div>
                          )}
                        </main>
                      </div>

                      {!isFilesEmpty && !readOnly ? (
                        <div className="shrink-0 border-t border-[var(--border)] bg-[var(--bg-elevated)] px-3 pt-2.5 pb-[calc(10px+env(safe-area-inset-bottom))] backdrop-blur-md">
                          <div className="mx-auto flex w-full max-w-2xl items-center gap-2">
                            <ViewModeToggle
                              value={viewMode}
                              onChange={handleViewModeChange}
                              compact
                              className="shrink-0"
                            />

                            <button
                              type="button"
                              onClick={() => setBurn((b) => !b)}
                              aria-pressed={burn}
                              title={burn ? 'Burn after read is on' : 'Toggle burn after read'}
                              aria-label="Toggle burn after read"
                              className={`inline-flex h-10 shrink-0 items-center justify-center gap-1 rounded-[3px] border px-3 text-xs font-medium transition active:scale-[0.97] cursor-pointer ${
                                burn
                                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                                  : 'border-[var(--border-strong)] bg-[var(--surface-1)] text-[var(--text-muted)] hover:text-[var(--text)]'
                              }`}
                            >
                              <Flame className="h-4 w-4" />
                              <span className="font-mono text-[11px]">1×</span>
                            </button>

                            <button
                              type="button"
                              onClick={openFilePicker}
                              className={`inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-[3px] border px-4 text-xs font-medium transition active:scale-[0.98] cursor-pointer ${
                                burn
                                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)]'
                                  : 'border-[var(--border-strong)] bg-[var(--surface-1)] text-[var(--text)] hover:border-[var(--accent)]/60 hover:bg-[var(--surface-2)]'
                              }`}
                            >
                              {burn ? (
                                <Flame className="h-3.5 w-3.5" />
                              ) : (
                                <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
                              )}
                              <span>{burn ? 'Upload one-time file' : 'Upload files'}</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          data-shatter
                          className="fixed bottom-[calc(14px+env(safe-area-inset-bottom))] left-4 z-30"
                        >
                          <ViewModeToggle
                            value={viewMode}
                            onChange={handleViewModeChange}
                            className="shadow-[var(--shadow-popover)]"
                          />
                        </div>
                      )}
                    </>
                  ) : (
                    <main className="flex min-h-0 flex-1 flex-col overflow-hidden">
                      <ChatStream
                        textItems={textItems}
                        revealedNotes={revealedNotes}
                        myPeerId={identity.peerId}
                        readOnly={readOnly}
                        burn={burn}
                        safeBottom
                        onToggleBurn={() => setBurn((b) => !b)}
                        onSendText={sendText}
                        onAttachFiles={openFilePicker}
                        onCopy={copyText}
                        onDelete={removeItem}
                        onRevealBurnText={revealBurnText}
                        onDismissRevealedNote={dismissRevealedNote}
                      />
                    </main>
                  )}
                </div>
              )}

              <ShareSheet
                open={shareOpen}
                roomName={room.name}
                onClose={() => setShareOpen(false)}
                onCopyLink={(url) => void copyText(url, 'Invite link copied')}
              />

              <DropOverlay visible={dragging && !readOnly} burn={burn} />
              <AsciiBurnBurst bursts={burnBursts} />
              <Toasts toasts={toasts} rightOffsetPx={isDesktop ? sidebarWidth : 0} />
            </>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}

export default App;
