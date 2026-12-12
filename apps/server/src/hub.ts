import { randomBytes, randomInt } from 'node:crypto';
import {
  isValidRoomCode,
  normalizeRoomCode,
  PROTOCOL_VERSION,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  type ClientMessage,
  type ServerMessage,
} from '@hq/protocol';
import type { LangCode, MatchConfig } from '@hq/engine';
import { categoryAvailability, classicLanguages, type CategoryAvailability } from '@hq/content';
import { checkAvatar, checkName } from './moderation';
import { Room, RoomError, type ContentSource, type Conn, type Timing } from './room';

/**
 * Munkamenet: a kliens eszközén tárolt token azonosítja. Újracsatlakozáskor
 * ugyanazzal a játékosazonosítóval tér vissza a szobájába.
 */
interface Session {
  token: string;
  playerId: string;
  roomCode: string | null;
  role: 'player' | 'display' | null;
  conn: ClientConn | null;
  lastSeen: number;
}

/** Egy élő kapcsolat a hub szemszögéből. */
export interface ClientConn extends Conn {
  session: Session | null;
  close(): void;
}

export interface HubOptions {
  timing: Timing;
  content: ContentSource;
  now?: () => number;
  rng?: () => number;
  log?: (event: string, data: Record<string, unknown>) => void;
  /** Lejárt (kapcsolat nélküli, szoba nélküli) munkamenetek törlése ennyi idő után. */
  sessionTtlMs?: number;
}

const randomToken = () => randomBytes(24).toString('base64url');
const cryptoRng = () => randomInt(0, 2 ** 32) / 2 ** 32;

export class Hub {
  readonly rooms = new Map<string, Room>();
  private sessions = new Map<string, Session>();
  private readonly now: () => number;
  private readonly rng: () => number;

  private readonly classicLangs: LangCode[];
  private readonly categories: CategoryAvailability;

  constructor(private readonly opts: HubOptions) {
    this.classicLangs = classicLanguages(opts.content);
    this.categories = categoryAvailability(opts.content);
    this.now = opts.now ?? Date.now;
    this.rng = opts.rng ?? cryptoRng;
  }

  stats(): { rooms: number; sessions: number; connected: number } {
    let connected = 0;
    for (const s of this.sessions.values()) if (s.conn) connected++;
    return { rooms: this.rooms.size, sessions: this.sessions.size, connected };
  }

  handle(conn: ClientConn, msg: ClientMessage): void {
    try {
      this.route(conn, msg);
    } catch (e) {
      if (e instanceof RoomError) {
        conn.send({
          t: 'error',
          code: e.code,
          message: e.message !== e.code ? e.message : errorText(e.code),
          ...(msg.t === 'pick' ? { actionId: msg.actionId } : {}),
        });
      } else {
        this.opts.log?.('handler_error', { error: String(e), msg: msg.t });
        conn.send({ t: 'error', code: 'server_error', message: errorText('server_error') });
      }
    }
  }

  disconnected(conn: ClientConn): void {
    const s = conn.session;
    if (!s || s.conn !== conn) return;
    s.conn = null;
    s.lastSeen = this.now();
    const room = s.roomCode ? this.rooms.get(s.roomCode) : undefined;
    if (!room) return;
    if (s.role === 'display') room.unwatch(conn);
    else room.disconnect(s.playerId, conn);
  }

  /** Régi, gazdátlan munkamenetek takarítása. */
  sweep(): void {
    const ttl = this.opts.sessionTtlMs ?? 6 * 60 * 60_000;
    const now = this.now();
    for (const [token, s] of this.sessions) {
      if (!s.conn && now - s.lastSeen > ttl) this.sessions.delete(token);
    }
  }

  private route(conn: ClientConn, msg: ClientMessage): void {
    if (msg.t === 'hello') return this.hello(conn, msg.protocolVersion, msg.sessionToken);
    if (msg.t === 'ping') return conn.send({ t: 'pong', at: msg.at, serverNow: this.now() });
    const s = conn.session;
    if (!s) throw new RoomError('bad_message', 'hello szükséges');
    s.lastSeen = this.now();

    switch (msg.t) {
      case 'create_room':
        return this.createRoom(conn, s, msg.name, msg.avatar, msg.config, msg.lang);
      case 'join_room':
        return this.joinRoom(conn, s, msg.code, msg.name, msg.avatar, msg.lang);
      case 'watch_room':
        return this.watchRoom(conn, s, msg.code);
    }

    const room = this.playerRoom(s);
    switch (msg.t) {
      case 'pick':
        return room.pick(s.playerId, msg.char, msg.tickNo, msg.actionId);
      case 'update_config':
        return room.updateConfig(s.playerId, msg.config);
      case 'start':
        return room.start(s.playerId);
      case 'pause':
        return room.pause(s.playerId);
      case 'cancel_pause':
        return room.cancelPause(s.playerId);
      case 'resume':
        return room.resume(s.playerId);
      case 'remove_player': {
        room.remove(s.playerId, msg.playerId);
        for (const other of this.sessions.values()) {
          if (other.playerId === msg.playerId && other.roomCode === room.code) other.roomCode = null;
        }
        return;
      }
      case 'close_room':
        return room.close(s.playerId);
      case 'stay_for_next':
        return room.stayForNext(s.playerId, msg.stays);
      case 'start_next':
        return room.startNext(s.playerId);
      case 'ready_next':
        return room.readyNext(s.playerId);
      case 'leave':
        room.leave(s.playerId);
        s.roomCode = null;
        s.role = null;
        conn.send({ t: 'left' });
        return;
    }
  }

  private hello(conn: ClientConn, version: number, token: string | undefined): void {
    if (version !== PROTOCOL_VERSION) {
      conn.send({ t: 'error', code: 'protocol_mismatch', message: errorText('protocol_mismatch') });
      return;
    }
    let s = token ? this.sessions.get(token) : undefined;
    if (!s) {
      s = {
        token: randomToken(),
        playerId: `p_${randomBytes(9).toString('base64url')}`,
        roomCode: null,
        role: null,
        conn: null,
        lastSeen: this.now(),
      };
      this.sessions.set(s.token, s);
    }
    // Ugyanaz a munkamenet új kapcsolaton: a régit lezárjuk.
    if (s.conn && s.conn !== conn) {
      const old = s.conn;
      this.disconnected(old);
      old.session = null;
      old.close();
    }
    s.conn = conn;
    s.lastSeen = this.now();
    conn.session = s;
    conn.send({
      t: 'welcome',
      protocolVersion: PROTOCOL_VERSION,
      sessionToken: s.token,
      serverNow: this.now(),
      classicLangs: this.classicLangs,
      categories: this.categories,
    });

    // Automatikus visszatérés a szobába.
    const room = s.roomCode ? this.rooms.get(s.roomCode) : undefined;
    if (!room) {
      s.roomCode = null;
      s.role = null;
      return;
    }
    if (s.role === 'display') {
      conn.send({ t: 'joined', code: room.code, playerId: null, role: 'display' });
      room.watch(conn);
      return;
    }
    if (!room.hasMember(s.playerId)) {
      s.roomCode = null;
      s.role = null;
      return;
    }
    const p = room.state.players.find((x) => x.id === s.playerId);
    conn.send({ t: 'joined', code: room.code, playerId: s.playerId, role: 'player' });
    if (p && (p.presence === 'connected' || p.presence === 'disconnected')) {
      try {
        room.join({ id: p.id, name: p.name, avatar: p.avatar }, conn);
        return;
      } catch {
        /* pl. véget ért meccs: csak állapotot küldünk */
      }
    }
    room.attach(s.playerId, conn);
    room.sendStateTo(s.playerId);
  }

  private leaveCurrent(s: Session, conn: ClientConn): void {
    const room = s.roomCode ? this.rooms.get(s.roomCode) : undefined;
    if (room) {
      if (s.role === 'display') room.unwatch(conn);
      else if (room.hasMember(s.playerId)) {
        try {
          room.leave(s.playerId);
        } catch {
          /* a szoba már nem fogad műveletet */
        }
      }
    }
    s.roomCode = null;
    s.role = null;
  }

  private createRoom(
    conn: ClientConn,
    s: Session,
    rawName: string,
    rawAvatar: string,
    config: Partial<MatchConfig> | undefined,
    lang: LangCode | undefined,
  ): void {
    const name = checkName(rawName);
    if (!name.ok) throw new RoomError('invalid_name', name.reason);
    this.leaveCurrent(s, conn);
    const code = this.newCode();
    const room = this.makeRoom(code, { id: s.playerId, name: name.name, avatar: checkAvatar(rawAvatar), lang: lang ?? 'hu' }, conn, config);
    this.rooms.set(code, room);
    s.roomCode = code;
    s.role = 'player';
    conn.send({ t: 'joined', code, playerId: s.playerId, role: 'player' });
    room.broadcast();
  }

  private joinRoom(conn: ClientConn, s: Session, rawCode: string, rawName: string, rawAvatar: string, lang?: LangCode): void {
    const code = normalizeRoomCode(rawCode);
    const room = isValidRoomCode(code) ? this.rooms.get(code) : undefined;
    if (!room) throw new RoomError('room_not_found');
    const name = checkName(rawName);
    if (!name.ok) throw new RoomError('invalid_name', name.reason);
    if (s.roomCode && s.roomCode !== code) this.leaveCurrent(s, conn);
    if (s.role === 'display') room.unwatch(conn);
    room.join({ id: s.playerId, name: name.name, avatar: checkAvatar(rawAvatar), ...(lang ? { lang } : {}) }, conn);
    s.roomCode = code;
    s.role = 'player';
    conn.send({ t: 'joined', code, playerId: s.playerId, role: 'player' });
    room.sendStateTo(s.playerId);
  }

  private watchRoom(conn: ClientConn, s: Session, rawCode: string): void {
    const code = normalizeRoomCode(rawCode);
    const room = isValidRoomCode(code) ? this.rooms.get(code) : undefined;
    if (!room) throw new RoomError('room_not_found');
    if (s.roomCode && s.roomCode !== code) this.leaveCurrent(s, conn);
    s.roomCode = code;
    s.role = 'display';
    conn.send({ t: 'joined', code, playerId: null, role: 'display' });
    room.watch(conn);
  }

  private playerRoom(s: Session): Room {
    const room = s.roomCode && s.role === 'player' ? this.rooms.get(s.roomCode) : undefined;
    if (!room || !room.hasMember(s.playerId)) throw new RoomError('not_in_room');
    return room;
  }

  private makeRoom(
    code: string,
    host: { id: string; name: string; avatar: string; lang?: LangCode },
    conn: ClientConn,
    config: Partial<MatchConfig> | undefined,
  ): Room {
    return new Room(code, host, conn, config, {
      timing: this.opts.timing,
      content: this.opts.content,
      rng: this.rng,
      now: this.now,
      onDispose: (c) => {
        this.rooms.delete(c);
        for (const s of this.sessions.values()) {
          if (s.roomCode === c) {
            s.roomCode = null;
            s.role = null;
          }
        }
      },
      ...(this.opts.log ? { log: this.opts.log } : {}),
    });
  }

  private newCode(): string {
    for (let attempt = 0; attempt < 1000; attempt++) {
      let code = '';
      for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)];
      if (!this.rooms.has(code)) return code;
    }
    throw new RoomError('server_error', 'Nincs szabad szobakód');
  }
}

export function errorText(code: string): string {
  const texts: Record<string, string> = {
    bad_message: 'Érvénytelen üzenet.',
    protocol_mismatch: 'Az alkalmazás elavult, frissítsd.',
    room_not_found: 'Nincs ilyen szoba.',
    already_in_room: 'Már egy szobában vagy.',
    not_in_room: 'Nem vagy szobában.',
    invalid_name: 'Ez a név nem használható.',
    rate_limited: 'Túl sok kérés, lassíts egy kicsit.',
    server_error: 'Szerverhiba történt.',
    wrong_phase: 'Ez most nem lehetséges.',
    stale_tick: 'Ez a kör már lezárult.',
    not_active: 'Ebben a feladványban még nem játszol.',
    no_lives: 'Elfogyott az életed ebben a feladványban.',
    invalid_char: 'Ez nem tippelhető betű.',
    char_used: 'Ezt a betűt már tippelték.',
    not_host: 'Ehhez szervezőnek kell lenned.',
    room_full: 'A szoba megtelt.',
    not_enough_players: 'Legalább két játékos kell.',
    unknown_player: 'Ismeretlen játékos.',
    removed: 'A szervező eltávolított ebből a meccsből.',
    invalid_config: 'Érvénytelen beállítás.',
  };
  return texts[code] ?? 'Hiba történt.';
}

export type { ServerMessage };
