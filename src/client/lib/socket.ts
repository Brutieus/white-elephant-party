import type { ClientMessage, ServerMessage } from '../../shared/types';

export class RoomSocket {
  private ws: WebSocket | null = null;
  private roomCode: string;
  private onMessage: (msg: ServerMessage) => void;
  private onStatus: (connected: boolean) => void;
  private closedManually = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingQueue: ClientMessage[] = [];
  private onOpenCallback?: () => void;

  constructor(
    roomCode: string,
    onMessage: (msg: ServerMessage) => void,
    onStatus: (connected: boolean) => void,
    onOpen?: () => void
  ) {
    this.roomCode = roomCode.toUpperCase();
    this.onMessage = onMessage;
    this.onStatus = onStatus;
    this.onOpenCallback = onOpen;
    this.connect();
  }

  private connect() {
    if (this.closedManually) return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws/${this.roomCode}`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.onStatus(true);
      this.onOpenCallback?.();
      while (this.pendingQueue.length > 0) {
        const next = this.pendingQueue.shift()!;
        this.send(next);
      }
    };

    ws.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(String(evt.data)) as ServerMessage;
        this.onMessage(parsed);
      } catch {
        // ignore malformed packet
      }
    };

    ws.onclose = () => {
      this.onStatus(false);
      if (!this.closedManually) {
        this.reconnectTimer = setTimeout(() => this.connect(), 1500);
      }
    };

    ws.onerror = () => {
      this.onStatus(false);
    };
  }

  send(msg: ClientMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    } else {
      this.pendingQueue.push(msg);
    }
  }

  close() {
    this.closedManually = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.ws?.close();
    this.ws = null;
  }
}
