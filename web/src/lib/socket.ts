import type { DeviceIdentity } from './device';
import type { ServerEvent } from './types';

export interface SocketHandlers {
  onEvent: (event: ServerEvent) => void;
  onPermanentDisconnect: () => void;
  onConnected?: (isReconnect: boolean) => void;
  onDisconnected?: () => void;
}

const MAX_RETRIES = 6;
const RETRY_DELAYS_MS = [600, 1200, 2400, 4000, 5000, 5000];

export class RoomSocket {
  private ws: WebSocket | null = null;
  private disposed = false;
  private attempts = 0;
  private hasConnectedOnce = false;
  private retryTimer: number | null = null;
  private closedByRoom = false;
  private deviceName: string;

  constructor(
    private readonly identity: DeviceIdentity,
    private readonly handlers: SocketHandlers,
  ) {
    this.deviceName = identity.device;
    window.addEventListener('online', this.handleWake);
    document.addEventListener('visibilitychange', this.handleVisibility);
    this.connect();
  }

  rename(device: string): void {
    this.deviceName = device;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'rename', device }));
    }
  }

  private handleWake = () => {
    if (this.disposed || this.closedByRoom) return;
    if (!this.ws || this.ws.readyState === WebSocket.CLOSED) {
      if (this.retryTimer !== null) {
        window.clearTimeout(this.retryTimer);
        this.retryTimer = null;
      }
      this.attempts = 0;
      this.connect();
    }
  };

  private handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      this.handleWake();
    }
  };

  private connect(): void {
    if (this.disposed || this.closedByRoom) return;

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      if (this.disposed) {
        ws.close();
        return;
      }
      const isReconnect = this.hasConnectedOnce;
      this.hasConnectedOnce = true;
      this.attempts = 0;
      ws.send(
        JSON.stringify({
          type: 'hello',
          peerId: this.identity.peerId,
          device: this.deviceName,
        }),
      );
      this.handlers.onConnected?.(isReconnect);
    };

    ws.onmessage = (msg) => {
      try {
        const event = JSON.parse(String(msg.data)) as ServerEvent;
        if (event.type === 'room:closed') {
          this.closedByRoom = true;
        }
        this.handlers.onEvent(event);
      } catch {
        // ignore malformed frames
      }
    };

    ws.onclose = () => {
      if (this.ws === ws) {
        this.ws = null;
      }
      if (this.disposed || this.closedByRoom) return;

      this.handlers.onDisconnected?.();

      if (this.attempts >= MAX_RETRIES) {
        this.handlers.onPermanentDisconnect();
        return;
      }

      const delay = RETRY_DELAYS_MS[this.attempts] ?? 5000;
      this.attempts += 1;
      this.retryTimer = window.setTimeout(() => {
        this.retryTimer = null;
        this.connect();
      }, delay);
    };
  }

  dispose(): void {
    this.disposed = true;
    window.removeEventListener('online', this.handleWake);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.onmessage = null;
      this.ws.onopen = null;
      this.ws.close();
      this.ws = null;
    }
  }
}
