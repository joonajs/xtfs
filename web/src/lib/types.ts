export interface Peer {
  peerId: string;
  device: string;
  joinedAt: number;
}

export interface ItemFrom {
  peerId: string;
  device: string;
}

export interface RoomItem {
  id: string;
  kind: 'file' | 'text';
  name: string;
  size: number;
  mime: string;
  createdAt: number;
  from: ItemFrom;
  burn: boolean;
  downloads: number;
  text?: string;
}

export interface RevealedBurnItem {
  id: string;
  text: string;
  from: ItemFrom;
  createdAt: number;
}

export interface ShareUrlEntry {
  label: string;
  url: string;
}

export interface RoomInfo {
  name: string;
  expiresAt: number | null;
  ttlMs: number | null;
  serverNow: number;
  maxSize: number;
  usedBytes: number;
  readOnly: boolean;
  allowRemoteDestroy: boolean;
}

export interface RoomState {
  room: RoomInfo;
  items: RoomItem[];
  peers: Peer[];
  you: {
    peerId?: string | null;
  };
}

export interface UploadTask {
  tempId: string;
  name: string;
  size: number;
  progress: number;
  speedBps: number;
  burn: boolean;
  status: 'queued' | 'uploading' | 'error';
  error?: string;
  cancel: () => void;
  retry: () => void;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'default' | 'burn' | 'error';
}

export type ServerEvent =
  | { type: 'peers'; peers: Peer[] }
  | { type: 'item:add'; item: RoomItem }
  | { type: 'item:update'; item: RoomItem }
  | { type: 'item:remove'; id: string; reason: 'burned' | 'deleted' }
  | { type: 'room'; room: RoomInfo }
  | { type: 'resync' }
  | { type: 'room:closed' };
