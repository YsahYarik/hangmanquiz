import {
  advanceAfterRound,
  allReadyNext,
  markReadyNext,
  cancelPause,
  closeByHost,
  createMatch,
  createNextMatch,
  disconnectPlayer,
  EngineError,
  endMatch,
  findPlayer,
  isRunning,
  joinPlayer,
  leavePlayer,
  openTick,
  publicView,
  removePlayer,
  requestPause,
  resolveTick,
  resume,
  setStaysForNext,
  startMatch,
  submitPick,
  transferHost,
  updateConfig,
  type MatchConfig,
  type MatchState,
  type LangCode,
  type Rng,
} from '@hq/engine';
import { buildMatchPuzzles, type GameContent } from '@hq/content';
import type { ErrorCode, NoticeKind, RoomSnapshot, ServerMessage } from '@hq/protocol';

/** Egy kliens kapcsolata, ahogy a szoba látja. */
export interface Conn {
  send(msg: ServerMessage): void;
}

export interface Timing {
  preludeMs: number;
  revealMs: number;
  /** Feladványok között legfeljebb eddig vár a szerver a „Jöhet” gombokra. */
  roundEndMs: number;
  /** A tippidő ms-ban (tesztben rövidíthető). */
  tickMs: (config: MatchConfig) => number;
  hostGraceMs: number;
  abandonMs: number;
  idleAfterEndMs: number;
}

export const DEFAULT_TIMING: Timing = {
  preludeMs: 3000,
  revealMs: 6000,
  // Az utolsó 10 mp-ben a kliens figyelmeztet (hang, villogó gomb, visszaszámlálás).
  roundEndMs: 40_000,
  tickMs: (c) => c.tickSeconds * 1000,
  hostGraceMs: 15_000,
  abandonMs: 60_000,
  idleAfterEndMs: 10 * 60_000,
};

export type ContentSource = GameContent;

export interface RoomDeps {
  timing: Timing;
  content: ContentSource;
  rng: Rng;
  now: () => number;
  /** A szoba megszűnt (mindenki távozott vagy lejárt). */
  onDispose: (code: string) => void;
  log?: (event: string, data: Record<string, unknown>) => void;
}

export class RoomError extends Error {
  constructor(public readonly code: ErrorCode, message?: string) {
    super(message ?? code);
  }
}

interface Member {
  playerId: string;
  conn: Conn | null;
}

/**
 * Egy szoba: a motor állapota, az időzítők és a kapcsolatok. A szoba túlél több
 * bajnokságot (azonos kód és kijelző-link).
 */
export class Room {
  state: MatchState;
  matchNo = 1;
  private members = new Map<string, Member>();
  private displays = new Set<Conn>();
  private phaseTimer: ReturnType<typeof setTimeout> | null = null;
  private phaseKey = '';
  private phaseEndsAt: number | null = null;
  private hostGraceTimer: ReturnType<typeof setTimeout> | null = null;
  private abandonTimer: ReturnType<typeof setTimeout> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private disposed = false;

  constructor(
    readonly code: string,
    host: { id: string; name: string; avatar: string; lang?: LangCode },
    hostConn: Conn,
    config: Partial<MatchConfig> | undefined,
    private readonly deps: RoomDeps,
  ) {
    this.state = createMatch({
      host,
      config: config ?? {},
      scoreTables: deps.content.scoreTables,
      contentVersion: deps.content.contentVersion,
    });
    this.members.set(host.id, { playerId: host.id, conn: hostConn });
    this.log('room_created', { host: host.id });
  }

  get isDisposed(): boolean {
    return this.disposed;
  }

  get hostId(): string {
    return this.state.hostId;
  }

  hasMember(playerId: string): boolean {
    return this.members.has(playerId);
  }

  connectedPlayerCount(): number {
    return [...this.members.values()].filter((m) => m.conn !== null).length;
  }

  // ---------- Belépés, kilépés, kapcsolat ----------

  join(player: { id: string; name: string; avatar: string; lang?: LangCode }, conn: Conn): void {
    this.act(player.id, () => {
      joinPlayer(this.state, player);
      this.members.set(player.id, { playerId: player.id, conn });
      if (player.id === this.state.hostId) this.clearHostGrace();
    });
  }

  watch(conn: Conn): void {
    this.displays.add(conn);
    conn.send({ t: 'state', room: this.snapshot(null) });
  }

  /** Kapcsolat hozzárendelése motorművelet nélkül (pl. kiléptetett tag nézőként). */
  attach(playerId: string, conn: Conn): void {
    const m = this.members.get(playerId);
    if (m) m.conn = conn;
    this.updateLifecycleTimers();
  }

  unwatch(conn: Conn): void {
    this.displays.delete(conn);
  }

  /** Hálózati szakadás: a hely foglalt marad. */
  disconnect(playerId: string, conn: Conn): void {
    const m = this.members.get(playerId);
    if (!m || m.conn !== conn) return;
    m.conn = null;
    this.act(playerId, () => {
      const p = findPlayer(this.state, playerId);
      if (p && (p.presence === 'connected' || p.presence === 'disconnected')) {
        disconnectPlayer(this.state, playerId);
      }
      if (playerId === this.state.hostId) this.startHostGrace();
    });
  }

  leave(playerId: string): void {
    this.act(playerId, () => {
      const p = findPlayer(this.state, playerId);
      if (p) leavePlayer(this.state, playerId, this.deps.rng);
      this.members.delete(playerId);
    });
  }

  // ---------- Játékosműveletek ----------

  pick(playerId: string, char: string, tickNo: number, actionId: string): void {
    const accepted = this.act(playerId, () => submitPick(this.state, playerId, char, tickNo));
    this.members.get(playerId)?.conn?.send({ t: 'pick_ack', actionId, char: accepted, tickNo });
  }

  updateConfig(playerId: string, config: Partial<MatchConfig>): void {
    this.act(playerId, () => updateConfig(this.state, playerId, config));
  }

  start(playerId: string): void {
    this.act(playerId, () => {
      const puzzles = buildMatchPuzzles(this.deps.content, this.state.config, this.deps.rng);
      startMatch(this.state, playerId, puzzles);
      this.log('match_started', { matchNo: this.matchNo, players: this.state.players.length });
    });
  }

  pause(playerId: string): void {
    this.act(playerId, () => requestPause(this.state, playerId));
  }

  cancelPause(playerId: string): void {
    this.act(playerId, () => cancelPause(this.state, playerId));
  }

  resume(playerId: string): void {
    this.act(playerId, () => resume(this.state, playerId));
  }

  remove(byId: string, targetId: string): void {
    this.act(byId, () => {
      removePlayer(this.state, byId, targetId, this.deps.rng);
      this.log('player_removed', { by: byId, target: targetId });
      const m = this.members.get(targetId);
      m?.conn?.send({ t: 'notice', kind: 'removed', message: 'A szervező eltávolított a meccsből.' });
      this.members.delete(targetId);
    });
  }

  close(playerId: string): void {
    this.act(playerId, () => {
      closeByHost(this.state, playerId);
      this.log('match_closed', { by: playerId });
    });
  }

  stayForNext(playerId: string, stays: boolean): void {
    this.act(playerId, () => setStaysForNext(this.state, playerId, stays));
  }

  /** Feladványok között: „Jöhet az új feladvány”. Ha mindenki jelezte, azonnal indul. */
  readyNext(playerId: string): void {
    this.act(playerId, () => markReadyNext(this.state, playerId));
  }

  startNext(playerId: string): void {
    this.act(playerId, () => {
      const next = createNextMatch(this.state, playerId);
      this.state = next;
      this.matchNo++;
      for (const id of [...this.members.keys()]) {
        if (!findPlayer(next, id)) {
          // Aki nem maradt, a szobát látja, de nem játékos: újra csatlakozhat.
          const m = this.members.get(id);
          if (!m?.conn) this.members.delete(id);
        }
      }
      // Lecsatlakozott tagok az új lobbyban lecsatlakozottként szerepelnek.
      for (const p of next.players) {
        if (!this.members.get(p.id)?.conn) disconnectPlayer(next, p.id);
      }
      this.log('next_match', { matchNo: this.matchNo });
    });
  }

  // ---------- Közös műveletkeret ----------

  /** Motorművelet futtatása: hibafordítás, értesítések, időzítés, szétküldés. */
  private act<T>(_actorId: string, fn: () => T): T {
    if (this.disposed) throw new RoomError('room_not_found');
    const hostBefore = this.state.hostId;
    const versionBefore = this.state.stateVersion;
    const stateBefore = this.state;
    let result: T;
    try {
      result = fn();
    } catch (e) {
      if (e instanceof EngineError) throw new RoomError(e.code);
      throw e;
    }
    this.afterChange(hostBefore, versionBefore, stateBefore);
    return result;
  }

  private afterChange(hostBefore: string, versionBefore: number, stateBefore: MatchState): void {
    if (this.state.hostId !== hostBefore) this.announceHost();
    // Feladványok között: ha minden jelen lévő játékos jelezte, jöhet a következő.
    // (A tippciklus szándékosan nem zár korán: a határidőig módosítható a betű.)
    if (allReadyNext(this.state)) {
      this.clearPhaseTimer();
      advanceAfterRound(this.state);
    }
    this.drive();
    this.updateLifecycleTimers();
    if (this.state !== stateBefore || this.state.stateVersion !== versionBefore) this.broadcast();
  }

  private announceHost(): void {
    const host = findPlayer(this.state, this.state.hostId);
    this.log('host_changed', { host: this.state.hostId });
    this.clearHostGrace();
    this.notice('host_changed', `Új szervező: ${host?.name ?? '?'}`, this.state.hostId);
    this.members.get(this.state.hostId)?.conn?.send({
      t: 'notice',
      kind: 'you_are_host',
      message: 'Te lettél a szervező.',
    });
  }

  private notice(kind: NoticeKind, message: string, playerId?: string): void {
    const msg: ServerMessage = { t: 'notice', kind, message, ...(playerId ? { playerId } : {}) };
    for (const m of this.members.values()) m.conn?.send(msg);
    for (const d of this.displays) d.send(msg);
  }

  // ---------- Fázisidőzítés ----------

  private drive(): void {
    const s = this.state;
    const key = `${this.matchNo}:${s.phase}:${s.roundIndex}:${s.tickNo}`;
    if (key === this.phaseKey) return;
    this.phaseKey = key;
    this.clearPhaseTimer();
    const t = this.deps.timing;
    switch (s.phase) {
      case 'prelude':
        this.schedulePhase(t.preludeMs, () => openTick(this.state));
        break;
      case 'tick':
        this.schedulePhase(t.tickMs(s.config), () => this.resolve());
        break;
      case 'reveal':
        this.schedulePhase(t.revealMs, () => openTick(this.state));
        break;
      case 'roundEnd':
        this.schedulePhase(t.roundEndMs, () => advanceAfterRound(this.state));
        break;
      default:
        this.phaseEndsAt = null;
    }
  }

  private resolve(): void {
    resolveTick(this.state, this.deps.rng);
    const kicked = this.state.lastTick?.roundEnded ? this.state.afkKickedLastRound : [];
    for (const id of kicked) {
      const p = findPlayer(this.state, id);
      this.log('afk_kicked', { player: id });
      this.notice('afk_kicked', `${p?.name ?? '?'} inaktivitás miatt kilépett a meccsből.`, id);
    }
    if (this.state.phase === 'matchEnd') this.log('match_completed', { matchNo: this.matchNo });
  }

  private schedulePhase(ms: number, fn: () => void): void {
    this.phaseEndsAt = this.deps.now() + ms;
    this.phaseTimer = setTimeout(() => {
      this.phaseTimer = null;
      if (this.disposed) return;
      const hostBefore = this.state.hostId;
      const versionBefore = this.state.stateVersion;
      const stateBefore = this.state;
      try {
        fn();
      } catch (e) {
        this.log('timer_error', { error: String(e) });
        endMatch(this.state, 'server_error');
      }
      this.afterChange(hostBefore, versionBefore, stateBefore);
    }, ms);
  }

  private clearPhaseTimer(): void {
    if (this.phaseTimer) clearTimeout(this.phaseTimer);
    this.phaseTimer = null;
    this.phaseEndsAt = null;
  }

  // ---------- Szervezői türelmi idő, elhagyás, tétlenség ----------

  private startHostGrace(): void {
    if (this.hostGraceTimer) return;
    this.hostGraceTimer = setTimeout(() => {
      this.hostGraceTimer = null;
      if (this.disposed) return;
      const host = this.members.get(this.state.hostId);
      if (host?.conn) return;
      const hostBefore = this.state.hostId;
      const v = this.state.stateVersion;
      transferHost(this.state, this.deps.rng);
      this.afterChange(hostBefore, v, this.state);
    }, this.deps.timing.hostGraceMs);
  }

  private clearHostGrace(): void {
    if (this.hostGraceTimer) clearTimeout(this.hostGraceTimer);
    this.hostGraceTimer = null;
  }

  private updateLifecycleTimers(): void {
    const anyone = this.connectedPlayerCount() > 0;
    if (anyone && this.abandonTimer) {
      clearTimeout(this.abandonTimer);
      this.abandonTimer = null;
    }
    if (!anyone && !this.abandonTimer) {
      this.abandonTimer = setTimeout(() => {
        this.abandonTimer = null;
        if (this.connectedPlayerCount() > 0) return;
        if (isRunning(this.state)) {
          endMatch(this.state, 'abandoned');
          this.notice('room_abandoned', 'Mindenki távozott, a meccs megszakadt.');
          this.broadcast();
        }
        this.log('room_abandoned', {});
        this.dispose();
      }, this.deps.timing.abandonMs);
    }
    const ended = this.state.phase === 'matchEnd' || this.state.phase === 'aborted';
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = null;
    if (ended) {
      this.idleTimer = setTimeout(() => {
        this.notice('room_closed', 'A szoba tétlenség miatt bezárult.');
        this.log('room_idle_closed', {});
        this.dispose();
      }, this.deps.timing.idleAfterEndMs);
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearPhaseTimer();
    this.clearHostGrace();
    if (this.abandonTimer) clearTimeout(this.abandonTimer);
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.deps.onDispose(this.code);
  }

  // ---------- Szétküldés ----------

  snapshot(viewerId: string | null): RoomSnapshot {
    return {
      code: this.code,
      matchNo: this.matchNo,
      state: publicView(this.state, viewerId),
      phaseEndsAt: this.phaseEndsAt,
      serverNow: this.deps.now(),
    };
  }

  broadcast(): void {
    for (const m of this.members.values()) {
      m.conn?.send({ t: 'state', room: this.snapshot(m.playerId) });
    }
    if (this.displays.size > 0) {
      const room = this.snapshot(null);
      for (const d of this.displays) d.send({ t: 'state', room });
    }
  }

  sendStateTo(playerId: string): void {
    const m = this.members.get(playerId);
    m?.conn?.send({ t: 'state', room: this.snapshot(playerId) });
  }

  private log(event: string, data: Record<string, unknown>): void {
    this.deps.log?.(event, { room: this.code, ...data });
  }
}
