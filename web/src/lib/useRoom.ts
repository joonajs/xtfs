import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BurnBurst, ShatterRect } from '../components/AsciiExplosionCanvas';
import {
  ApiError,
  UnauthorizedError,
  burnTextItem,
  copyToClipboard,
  createTextItem,
  deleteItem,
  destroyRoom,
  fetchRoomState,
  submitPin,
  uploadFileWithProgress,
} from './api';
import { getDeviceIdentity } from './device';
import { RoomSocket } from './socket';
import type {
  Peer,
  RevealedBurnItem,
  RoomInfo,
  RoomItem,
  ToastMessage,
  UploadTask,
} from './types';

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

export function useRoom() {
  const identity = useMemo(() => getDeviceIdentity(), []);
  const [status, setStatus] = useState<RoomStatus>({ kind: 'loading' });
  const [connectionState, setConnectionState] = useState<'connected' | 'reconnecting'>('connected');
  const [room, setRoom] = useState<RoomInfo | null>(null);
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

  const syncState = useCallback(async (isInitial: boolean) => {
    try {
      const data = await fetchRoomState();
      setRoom(data.room);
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
  }, []);

  const loadState = useCallback(() => syncState(true), [syncState]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  useEffect(() => {
    if (status.kind !== 'ready') return;

    const socket = new RoomSocket(identity, {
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
              if (!prevIds.has(p.peerId) && p.peerId !== identity.peerId) {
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
            setRoom(ev.room);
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

    return () => socket.dispose();
  }, [status.kind, identity, pushToast, syncState, triggerClosed]);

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
        const item = await createTextItem(text, burn, identity);
        setItems((prev) => (prev.some((i) => i.id === item.id) ? prev : [item, ...prev]));
      } catch (err) {
        const message = err instanceof ApiError ? err.message : 'Failed to send text';
        pushToast(message, 'error');
        throw err;
      }
    },
    [identity, pushToast],
  );

  const uploadFiles = useCallback(
    (files: FileList | File[], burn: boolean) => {
      const list = Array.from(files);
      for (const file of list) {
        const tempId = makeTempId();
        let cancelled = false;

        const { promise, cancel } = uploadFileWithProgress(
          file,
          burn,
          identity,
          (progress, speedBps) => {
            setUploads((prev) =>
              prev.map((u) => (u.tempId === tempId ? { ...u, progress, speedBps } : u)),
            );
          },
        );

        const task: UploadTask = {
          tempId,
          name: file.name || 'file',
          size: file.size,
          progress: 0,
          speedBps: 0,
          burn,
          status: 'uploading',
          cancel: () => {
            cancelled = true;
            cancel();
            setUploads((prev) => prev.filter((u) => u.tempId !== tempId));
          },
        };

        setUploads((prev) => [task, ...prev]);

        promise
          .then((item) => {
            setUploads((prev) => prev.filter((u) => u.tempId !== tempId));
            setItems((prev) => (prev.some((i) => i.id === item.id) ? prev : [item, ...prev]));
          })
          .catch((err) => {
            if (cancelled) return;
            const errorMsg =
              err instanceof ApiError && err.status === 413
                ? 'Room storage limit reached'
                : err instanceof Error
                  ? err.message
                  : 'Upload failed';
            setUploads((prev) =>
              prev.map((u) =>
                u.tempId === tempId ? { ...u, status: 'error', error: errorMsg } : u,
              ),
            );
          });
      }
    },
    [identity],
  );

  const dismissUpload = useCallback((tempId: string) => {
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
    items,
    peers,
    uploads,
    toasts,
    burnBursts,
    revealedNotes,
    loadState,
    unlockWithPin,
    sendText,
    uploadFiles,
    dismissUpload,
    removeItem,
    revealBurnText,
    dismissRevealedNote,
    copyText,
    pushToast,
    triggerRoomDestroy,
  };
}
