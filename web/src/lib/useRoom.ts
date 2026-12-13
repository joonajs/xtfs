import { useCallback, useEffect, useRef, useState } from 'react';
import type { BurnBurst, ShatterRect } from '../components/AsciiExplosionCanvas';
import {
  ApiError,
  UnauthorizedError,
  burnTextItem,
  clearAllItems,
  copyImageToClipboard,
  copyToClipboard,
  createTextItem,
  deleteItem,
  destroyRoom,
  extendRoomTtl,
  fetchRoomState,
  submitPin,
  uploadFileWithProgress,
} from './api';
import { getDeviceIdentity, saveDeviceName, type DeviceIdentity } from './device';
import { RoomSocket } from './socket';
import type {
  Peer,
  RevealedBurnItem,
  RoomInfo,
  RoomItem,
  ToastMessage,
  UploadTask,
} from './types';

const MAX_CONCURRENT_UPLOADS = 3;

export type RoomStatus =
  | { kind: 'loading' }
  | { kind: 'unauthorized'; pinEnabled: boolean }
  | { kind: 'ready' }
  | { kind: 'error'; message: string }
  | { kind: 'closed'; shatterRects: ShatterRect[] };

function makeTempId(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return 'up_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function captureShatterRects(): ShatterRect[] {
  if (typeof document === 'undefined') return [];
  const nodes = document.querySelectorAll('[data-shatter]');
  const rects: ShatterRect[] = [];
  nodes.forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      rects.push({ left: r.left, top: r.top, width: r.width, height: r.height });
    }
  });
  return rects;
}

interface QueuedUpload {
  tempId: string;
  file: File;
  burn: boolean;
}

export function useRoom() {
  const [identity, setIdentity] = useState<DeviceIdentity>(() => getDeviceIdentity());
  const identityRef = useRef(identity);
  identityRef.current = identity;

  const [status, setStatus] = useState<RoomStatus>({ kind: 'loading' });
  const [connectionState, setConnectionState] = useState<'connected' | 'reconnecting'>('connected');
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [items, setItems] = useState<RoomItem[]>([]);
  const [peers, setPeers] = useState<Peer[]>([]);
  const [uploads, setUploads] = useState<UploadTask[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [burnBursts, setBurnBursts] = useState<BurnBurst[]>([]);
  const [revealedNotes, setRevealedNotes] = useState<RevealedBurnItem[]>([]);

  const knownPeersRef = useRef<Set<string>>(new Set());
  const itemsRef = useRef<RoomItem[]>([]);
  itemsRef.current = items;
  const selfBurnedIdsRef = useRef<Set<string>>(new Set());
  const closedRef = useRef(false);
  const socketRef = useRef<RoomSocket | null>(null);

  // Concurrency-limited upload queue refs
  const activeCountRef = useRef(0);
  const queueRef = useRef<QueuedUpload[]>([]);
  const inFlightCancelRef = useRef<Map<string, () => void>>(new Map());
  const cancelledIdsRef = useRef<Set<string>>(new Set());
  const retryableRef = useRef<Map<string, { file: File; burn: boolean }>>(new Map());

  const applyRoomInfo = useCallback((info: RoomInfo) => {
    setRoom(info);
    if (typeof info.serverNow === 'number' && Number.isFinite(info.serverNow)) {
      setClockOffsetMs(info.serverNow - Date.now());
    }
  }, []);

  const triggerClosed = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    const rects = captureShatterRects();
    setStatus({ kind: 'closed', shatterRects: rects });
  }, []);

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'default') => {
    const id = makeTempId();
    setToasts((prev) => [...prev.slice(-2), { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2600);
  }, []);

  const syncState = useCallback(
    async (isInitial: boolean) => {
      try {
        const data = await fetchRoomState();
        applyRoomInfo(data.room);
        setItems([...data.items].sort((a, b) => b.createdAt - a.createdAt));
        setPeers(data.peers);
        knownPeersRef.current = new Set(data.peers.map((p) => p.peerId));
        closedRef.current = false;
        setConnectionState('connected');
        setStatus({ kind: 'ready' });
      } catch (err) {
        if (err instanceof UnauthorizedError) {
          setStatus({ kind: 'unauthorized', pinEnabled: err.pinEnabled });
        } else if (isInitial) {
          setStatus({
            kind: 'error',
            message: err instanceof Error ? err.message : 'Unable to reach room server',
          });
        }
      }
    },
    [applyRoomInfo],
  );

  const loadState = useCallback(() => syncState(true), [syncState]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  useEffect(() => {
    if (status.kind !== 'ready') return;

    const socket = new RoomSocket(identityRef.current, {
      onConnected: (isReconnect) => {
        setConnectionState('connected');
        if (isReconnect) {
          void syncState(false);
        }
      },
      onDisconnected: () => {
        setConnectionState('reconnecting');
      },
      onEvent: (ev) => {
        switch (ev.type) {
          case 'peers': {
            const prevIds = knownPeersRef.current;
            for (const p of ev.peers) {
              if (!prevIds.has(p.peerId) && p.peerId !== identityRef.current.peerId) {
                pushToast(`${p.device} joined`);
              }
            }
            knownPeersRef.current = new Set(ev.peers.map((p) => p.peerId));
            setPeers(ev.peers);
            break;
          }
          case 'item:add': {
            setItems((prev) => {
              if (prev.some((i) => i.id === ev.item.id)) return prev;
              return [ev.item, ...prev];
            });
            break;
          }
          case 'item:update': {
            setItems((prev) => prev.map((i) => (i.id === ev.item.id ? ev.item : i)));
            break;
          }
          case 'item:remove': {
            const existing = itemsRef.current.find((i) => i.id === ev.id);
            const wasSelfBurned = selfBurnedIdsRef.current.has(ev.id);
            if (ev.reason === 'burned') {
              const el = document.querySelector(`[data-item-id="${CSS.escape(ev.id)}"]`);
              if (el) {
                const r = el.getBoundingClientRect();
                if (r.width > 0 && r.height > 0) {
                  setBurnBursts((prev) => [
                    ...prev.slice(-6),
                    {
                      id: ev.id,
                      rect: { left: r.left, top: r.top, width: r.width, height: r.height },
                    },
                  ]);
                }
              }
            }
            if (wasSelfBurned) {
              selfBurnedIdsRef.current.delete(ev.id);
            } else if (ev.reason === 'burned' && existing) {
              pushToast(`${existing.name} burned`, 'burn');
            }
            setItems((prev) => prev.filter((i) => i.id !== ev.id));
            break;
          }
          case 'room': {
            applyRoomInfo(ev.room);
            break;
          }
          case 'resync': {
            void syncState(false);
            break;
          }
          case 'room:closed': {
            triggerClosed();
            break;
          }
        }
      },
      onPermanentDisconnect: () => {
        triggerClosed();
      },
    });

    socketRef.current = socket;
    return () => {
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
      socket.dispose();
    };
  }, [status.kind, applyRoomInfo, pushToast, syncState, triggerClosed]);

  const renameDevice = useCallback(
    (rawName: string) => {
      const updated = saveDeviceName(rawName);
      setIdentity(updated);
      identityRef.current = updated;
      socketRef.current?.rename(updated.device);
      pushToast(`Renamed to ${updated.device}`);
    },
    [pushToast],
  );

  const unlockWithPin = useCallback(
    async (pin: string) => {
      await submitPin(pin);
      await loadState();
    },
    [loadState],
  );

  const sendText = useCallback(
    async (text: string, burn: boolean) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      try {
        const item = await createTextItem(text, burn, identityRef.current);
        setItems((prev) => (prev.some((i) => i.id === item.id) ? prev : [item, ...prev]));
      } catch (err) {
        const message = err instanceof ApiError ? err.message : 'Failed to send text';
        pushToast(message, 'error');
        throw err;
      }
    },
    [pushToast],
  );

  const pumpQueueRef = useRef<() => void>(() => {});

  const startUploadEntry = useCallback((entry: QueuedUpload) => {
    const { tempId, file, burn } = entry;
    activeCountRef.current += 1;
    cancelledIdsRef.current.delete(tempId);

    setUploads((prev) =>
      prev.map((u) =>
        u.tempId === tempId
          ? { ...u, status: 'uploading', progress: 0, speedBps: 0, error: undefined }
          : u,
      ),
    );

    const { promise, cancel } = uploadFileWithProgress(
      file,
      burn,
      identityRef.current,
      (progress, speedBps) => {
        setUploads((prev) =>
          prev.map((u) => (u.tempId === tempId ? { ...u, progress, speedBps } : u)),
        );
      },
    );

    inFlightCancelRef.current.set(tempId, cancel);

    promise
      .then((item) => {
        inFlightCancelRef.current.delete(tempId);
        retryableRef.current.delete(tempId);
        activeCountRef.current = Math.max(0, activeCountRef.current - 1);
        setUploads((prev) => prev.filter((u) => u.tempId !== tempId));
        setItems((prev) => (prev.some((i) => i.id === item.id) ? prev : [item, ...prev]));
        pumpQueueRef.current();
      })
      .catch((err) => {
        inFlightCancelRef.current.delete(tempId);
        activeCountRef.current = Math.max(0, activeCountRef.current - 1);
        if (cancelledIdsRef.current.has(tempId)) {
          cancelledIdsRef.current.delete(tempId);
          retryableRef.current.delete(tempId);
          pumpQueueRef.current();
          return;
        }
        const errorMsg =
          err instanceof ApiError && err.status === 413
            ? 'Room storage limit reached'
            : err instanceof Error
              ? err.message
              : 'Upload failed';
        retryableRef.current.set(tempId, { file, burn });
        setUploads((prev) =>
          prev.map((u) =>
            u.tempId === tempId ? { ...u, status: 'error', error: errorMsg, speedBps: 0 } : u,
          ),
        );
        pumpQueueRef.current();
      });
  }, []);

  const pumpQueue = useCallback(() => {
    while (activeCountRef.current < MAX_CONCURRENT_UPLOADS && queueRef.current.length > 0) {
      const next = queueRef.current.shift();
      if (!next) break;
      startUploadEntry(next);
    }
  }, [startUploadEntry]);

  pumpQueueRef.current = pumpQueue;

  const cancelUpload = useCallback(
    (tempId: string) => {
      cancelledIdsRef.current.add(tempId);
      queueRef.current = queueRef.current.filter((q) => q.tempId !== tempId);
      retryableRef.current.delete(tempId);
      const cancelFn = inFlightCancelRef.current.get(tempId);
      if (cancelFn) {
        cancelFn();
      }
      setUploads((prev) => prev.filter((u) => u.tempId !== tempId));
      pumpQueue();
    },
    [pumpQueue],
  );

  const retryUpload = useCallback(
    (tempId: string) => {
      const stored = retryableRef.current.get(tempId);
      if (!stored) return;
      retryableRef.current.delete(tempId);
      setUploads((prev) =>
        prev.map((u) =>
          u.tempId === tempId
            ? { ...u, status: 'queued', progress: 0, speedBps: 0, error: undefined }
            : u,
        ),
      );
      queueRef.current.push({ tempId, file: stored.file, burn: stored.burn });
      pumpQueue();
    },
    [pumpQueue],
  );

  const uploadFiles = useCallback(
    (files: FileList | File[], burn: boolean) => {
      const list = Array.from(files);
      if (list.length === 0) return;

      const newTasks: UploadTask[] = [];
      for (const file of list) {
        const tempId = makeTempId();
        newTasks.push({
          tempId,
          name: file.name || 'file',
          size: file.size,
          progress: 0,
          speedBps: 0,
          burn,
          status: 'queued',
          cancel: () => cancelUpload(tempId),
          retry: () => retryUpload(tempId),
        });
        queueRef.current.push({ tempId, file, burn });
      }

      setUploads((prev) => [...newTasks.reverse(), ...prev]);
      pumpQueue();
    },
    [cancelUpload, retryUpload, pumpQueue],
  );

  const dismissUpload = useCallback((tempId: string) => {
    retryableRef.current.delete(tempId);
    setUploads((prev) => prev.filter((u) => u.tempId !== tempId));
  }, []);

  const removeItem = useCallback(
    async (id: string) => {
      try {
        await deleteItem(id);
        setItems((prev) => prev.filter((i) => i.id !== id));
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Delete failed', 'error');
      }
    },
    [pushToast],
  );

  const removeItems = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return;
      const deletedIds = new Set<string>();
      const concurrency = 4;
      let cursor = 0;

      const worker = async () => {
        while (cursor < ids.length) {
          const id = ids[cursor++]!;
          try {
            await deleteItem(id);
            deletedIds.add(id);
          } catch {
            // continue deleting remaining items
          }
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, ids.length) }, () => worker()),
      );

      if (deletedIds.size > 0) {
        setItems((prev) => prev.filter((i) => !deletedIds.has(i.id)));
        pushToast(
          `Deleted ${deletedIds.size} ${deletedIds.size === 1 ? 'file' : 'files'}`,
        );
      } else {
        pushToast('Failed to delete selected items', 'error');
      }
    },
    [pushToast],
  );

  const clearAll = useCallback(async () => {
    try {
      const removed = await clearAllItems();
      if (removed > 0) {
        pushToast(`Cleared ${removed} ${removed === 1 ? 'item' : 'items'}`);
      }
      await syncState(false);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to clear room', 'error');
    }
  }, [pushToast, syncState]);

  const extendTtl = useCallback(
    async (addSeconds = 900) => {
      try {
        const updatedRoom = await extendRoomTtl(addSeconds);
        applyRoomInfo(updatedRoom);
        const mins = Math.round(addSeconds / 60);
        pushToast(`TTL extended (+${mins}m)`);
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Failed to extend TTL', 'error');
      }
    },
    [applyRoomInfo, pushToast],
  );

  const revealBurnText = useCallback(
    async (item: RoomItem): Promise<string | null> => {
      selfBurnedIdsRef.current.add(item.id);
      const el = document.querySelector(`[data-item-id="${CSS.escape(item.id)}"]`);
      const rect = el?.getBoundingClientRect();
      try {
        const text = await burnTextItem(item.id);
        if (rect && rect.width > 0 && rect.height > 0) {
          setBurnBursts((prev) => [
            ...prev.slice(-6),
            {
              id: item.id,
              rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
            },
          ]);
        }
        setRevealedNotes((prev) => [
          {
            id: item.id,
            text,
            from: item.from,
            createdAt: item.createdAt,
          },
          ...prev.filter((n) => n.id !== item.id),
        ]);
        setItems((prev) => prev.filter((i) => i.id !== item.id));
        pushToast('Revealed — deleted from server', 'burn');
        return text;
      } catch (err) {
        selfBurnedIdsRef.current.delete(item.id);
        pushToast(err instanceof Error ? err.message : 'Already burned', 'error');
        return null;
      }
    },
    [pushToast],
  );

  const dismissRevealedNote = useCallback((id: string) => {
    setRevealedNotes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const copyText = useCallback(
    async (text: string, label = 'Copied') => {
      const ok = await copyToClipboard(text);
      if (ok) {
        pushToast(label);
      } else {
        pushToast('Copy blocked by browser', 'error');
      }
    },
    [pushToast],
  );

  const copyImage = useCallback(
    async (imageUrl: string) => {
      const ok = await copyImageToClipboard(imageUrl);
      if (ok) {
        pushToast('Image copied');
      } else {
        pushToast(
          window.isSecureContext
            ? 'Image copy not supported in this browser'
            : 'Image copy requires HTTPS (--tls) or localhost',
          'error',
        );
      }
    },
    [pushToast],
  );

  const triggerRoomDestroy = useCallback(async (): Promise<boolean> => {
    try {
      await destroyRoom();
      triggerClosed();
      return true;
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to end room', 'error');
      return false;
    }
  }, [pushToast, triggerClosed]);

  return {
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
  };
}
