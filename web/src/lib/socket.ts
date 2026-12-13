import type { DeviceIdentity } from './device';
import type { ServerEvent } from './types';

export interface SocketHandlers {
  onEvent: (event: ServerEvent) => void;
  onPermanentDisconnect: () => void;
  onConnected?: () => void;
}

export class RoomSocket {
  private ws: WebSocket | null = null;
  private disposed = false;
  private attempts = 0;
  private retryTimer: number | null = null;
  private closedByRoom = false;

  constructor(
    private readonly identity: DeviceIdentity,
    private readonly handlers: SocketHandlers,
  ) {
    this.connect();
  }

  private connect(): void {
    if (this.disposed || this.closedByRoom) return;

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.attempts = 0;
      ws.send(
        JSON.stringify({
          type: 'hello',
          peerId: this.identity.peerId,
          device: this.identity.device,
        }),
      );
      this.handlers.onConnected?.();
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
      this.ws = null;
      if (this.disposed || this.closedByRoom) return;

      if (this.attempts >= 3) {
        this.handlers.onPermanentDisconnect();
        return;
      }

      const delay = 600 * Math.pow(2, this.attempts);
      this.attempts += 1;
      this.retryTimer = window.setTimeout(() => this.connect(), delay);
    };
  }

  dispose(): void {
    this.disposed = true;
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
