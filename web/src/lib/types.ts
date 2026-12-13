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
  text?: string;
}

export interface RevealedBurnItem {
  id: string;
  text: string;
  from: ItemFrom;
  createdAt: number;
}

export interface RoomInfo {
  name: string;
  expiresAt: number | null;
  maxSize: number;
  usedBytes: number;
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
  status: 'uploading' | 'error';
  error?: string;
  cancel: () => void;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'default' | 'burn' | 'error';
}

export type ServerEvent =
  | { type: 'peers'; peers: Peer[] }
  | { type: 'item:add'; item: RoomItem }
  | { type: 'item:remove'; id: string; reason: 'burned' | 'deleted' }
  | { type: 'room'; room: RoomInfo }
  | { type: 'room:closed' };
