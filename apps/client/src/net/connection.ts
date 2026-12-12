import {
  PROTOCOL_VERSION,
  type ClientMessage,
  type NoticeKind,
  type RoomSnapshot,
  type ServerMessage,
} from '@hq/protocol';
import type { LangCode } from '@hq/engine';
import { serverUrl } from '../config';
import { storage } from './storage';

export type ConnStatus = 'connecting' | 'online' | 'offline' | 'outdated';

export interface Toast {
  id: number;
  kind: NoticeKind | 'error';
  message: string;
}

export interface ClientState {
  status: ConnStatus;
  role: 'player' | 'display' | null;
  code: string | null;
  playerId: string | null;
  room: RoomSnapshot | null;
  /** Szerveróra − helyi óra (ms). */
  clockOffset: number;
  /** A szerver által még vissza nem igazolt saját tipp. */
  pendingPick: { char: string; tickNo: number; actionId: string } | null;
  toasts: Toast[];
  lastError: { code: string; message: string } | null;
  /** Classic módban választható nyelvek (a szerver tartalma szerint). */
  classicLangs: LangCode[];
  /** Játszható kategóriák (a szerver tartalmából). */
  categories: { classic: Partial<Record<LangCode, string[]>>; babel: string[] };
}

const initial: ClientState = {
  status: 'connecting',
  role: null,
  code: null,
  playerId: null,
  room: null,
  clockOffset: 0,
  pendingPick: null,
  toasts: [],
  lastError: null,
  classicLangs: ['hu'],
  categories: { classic: {}, babel: [] },
};

type Listener = () => void;

/**
 * Egyetlen WebSocket-kapcsolat a szerverhez, automatikus újracsatlakozással.
 * A munkamenet-token az eszközön tárolódik, így megszakadás után ugyanabba a helyre térünk vissza.
 */
class Connection {
  private ws: WebSocket | null = null;
  private state: ClientState = initial;
  private listeners = new Set<Listener>();
  private retry = 0;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private queue: ClientMessage[] = [];
  private welcomed = false;
  private started = false;
  private toastSeq = 0;
  private actionSeq = 0;

  getState = (): ClientState => this.state;

  subscribe = (l: Listener): (() => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  private set(patch: Partial<ClientState>) {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }

  start() {
    if (this.started) return;
    this.started = true;
    void this.open();
  }

  private async open() {
    this.set({ status: 'connecting' });
    const token = await storage.getToken();
    let ws: WebSocket;
    try {
      ws = new WebSocket(serverUrl());
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;
    this.welcomed = false;
    ws.onopen = () => {
      this.retry = 0;
      ws.send(JSON.stringify({ t: 'hello', protocolVersion: PROTOCOL_VERSION, ...(token ? { sessionToken: token } : {}) }));
      this.pingTimer = setInterval(() => this.rawSend({ t: 'ping', at: Date.now() }), 20_000);
    };
    ws.onmessage = (ev) => {
      try {
        this.onMessage(JSON.parse(String(ev.data)) as ServerMessage);
      } catch {
        /* hibás üzenet: eldobjuk */
      }
    };
    ws.onclose = () => {
      if (this.pingTimer) clearInterval(this.pingTimer);
      this.pingTimer = null;
      if (this.ws === ws) this.ws = null;
      if (this.state.status !== 'outdated') this.scheduleReconnect();
    };
    ws.onerror = () => ws.close();
  }

  private scheduleReconnect() {
    this.set({ status: 'offline' });
    if (this.retryTimer) return;
    const delay = Math.min(10_000, 500 * 2 ** this.retry++);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.open();
    }, delay);
  }

  /** Azonnali újrapróbálás (pl. az alkalmazás előtérbe kerülésekor). */
  reconnectNow() {
    if (this.ws || this.state.status === 'outdated') return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    void this.open();
  }

  private onMessage(m: ServerMessage) {
    switch (m.t) {
      case 'welcome':
        void storage.setToken(m.sessionToken);
        this.welcomed = true;
        this.set({ status: 'online', clockOffset: m.serverNow - Date.now(), classicLangs: m.classicLangs, categories: m.categories });
        for (const q of this.queue.splice(0)) this.rawSend(q);
        return;
      case 'joined':
        this.set({ code: m.code, playerId: m.playerId, role: m.role, lastError: null });
        return;
      case 'state': {
        const cur = this.state.room;
        // Régebbi állapotot eldobunk (ugyanazon szoba, ugyanazon bajnokság).
        if (cur && cur.code === m.room.code && cur.matchNo === m.room.matchNo &&
            cur.state.stateVersion > m.room.state.stateVersion) return;
        const pending = this.state.pendingPick;
        const stillPending = pending && m.room.state.phase === 'tick' && m.room.state.tickNo === pending.tickNo
          ? pending : null;
        this.set({ room: m.room, clockOffset: m.room.serverNow - Date.now(), pendingPick: stillPending });
        return;
      }
      case 'pick_ack':
        if (this.state.pendingPick?.actionId === m.actionId) this.set({ pendingPick: null });
        return;
      case 'error':
        if (m.code === 'protocol_mismatch') {
          this.set({ status: 'outdated' });
          this.ws?.close();
        }
        if (m.actionId && this.state.pendingPick?.actionId === m.actionId) this.set({ pendingPick: null });
        this.set({ lastError: { code: m.code, message: m.message } });
        this.toast('error', m.message);
        return;
      case 'notice':
        if (m.kind === 'removed' || m.kind === 'room_closed' || m.kind === 'room_abandoned') {
          this.set({ role: null, code: null });
        }
        this.toast(m.kind, m.message);
        return;
      case 'left':
        this.set({ room: null, code: null, role: null, playerId: null });
        return;
      case 'pong':
        this.set({ clockOffset: m.serverNow - Date.now() });
        return;
    }
  }

  private toast(kind: Toast['kind'], message: string) {
    const id = ++this.toastSeq;
    this.set({ toasts: [...this.state.toasts, { id, kind, message }].slice(-3) });
    setTimeout(() => this.set({ toasts: this.state.toasts.filter((t) => t.id !== id) }), 3500);
  }

  private rawSend(m: ClientMessage) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m));
  }

  send(m: ClientMessage) {
    if (this.welcomed) this.rawSend(m);
    else this.queue.push(m);
  }

  clearError() {
    this.set({ lastError: null });
  }

  pick(char: string) {
    const room = this.state.room;
    if (!room || room.state.phase !== 'tick') return;
    const actionId = `a${Date.now().toString(36)}${++this.actionSeq}`;
    const tickNo = room.state.tickNo;
    this.set({ pendingPick: { char, tickNo, actionId } });
    this.send({ t: 'pick', char, tickNo, actionId });
  }

  leave() {
    this.send({ t: 'leave' });
    this.set({ room: null, code: null, role: null });
  }
}

export const connection = new Connection();
