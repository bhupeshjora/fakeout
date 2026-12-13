import { randomUUID } from 'node:crypto';
import type { WebSocket } from 'ws';
import { cleanFlag, cleanHandle, randomFlag, randomHandle } from './names';
import { Match, type RoundLog, type Seat } from './match';
import { isCard } from './rules';
import { stats } from './stats';

const QUEUE_MS = 2500;
const MILESTONES = new Set([3, 5, 8, 10, 15, 20, 25, 30, 40, 50]);

interface Player {
  id: string;
  ws: WebSocket;
  token: string;
  name: string;
  flag: string;
  streak: number;
  best: number;
  slain: number;
  match: Match | null;
  seatIndex: 0 | 1 | null;
  queueTimer: NodeJS.Timeout | null;
  roomCode: string | null;
  wantsRematch: boolean;
  welcomed: boolean;
}

interface Room {
  code: string;
  host: Player;
}

type ClientMsg =
  | { t: 'hello'; name: unknown; flag: unknown; tok: unknown; streak: unknown; best: unknown; slain: unknown }
  | { t: 'queue' }
  | { t: 'create' }
  | { t: 'join'; code: unknown }
  | { t: 'hover'; c: unknown }
  | { t: 'lock' }
  | { t: 'emote'; e: unknown }
  | { t: 'rematch' }
  | { t: 'leave' }
  | { t: 'cancel' };

export class Hub {
  private readonly players = new Map<WebSocket, Player>();
  private queue: Player[] = [];
  private readonly rooms = new Map<string, Room>();

  attach(ws: WebSocket): void {
    const player: Player = {
      id: randomUUID(),
      ws,
      token: '',
      name: 'Rogue',
      flag: 'US',
      streak: 0,
      best: 0,
      slain: 0,
      match: null,
      seatIndex: null,
      queueTimer: null,
      roomCode: null,
      wantsRematch: false,
      welcomed: false,
    };
    this.players.set(ws, player);
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      const text = toText(data);
      if (!text || text.length > 4096) return;
      const msg = parseClient(text);
      if (!msg) return;
      this.onMessage(player, msg);
    });
    ws.on('close', () => this.onClose(player));
    ws.on('error', () => {
      /* close follows */
    });
  }

  private onMessage(player: Player, msg: ClientMsg): void {
    if (msg.t !== 'hello' && !player.welcomed) return;
    switch (msg.t) {
      case 'hello':
        this.hello(player, msg);
        break;
      case 'queue':
        this.enqueue(player);
        break;
      case 'create':
        this.createRoom(player);
        break;
      case 'join':
        this.joinRoom(player, msg.code);
        break;
      case 'hover':
        if (player.match && player.seatIndex !== null && isCard(msg.c)) player.match.hover(player.seatIndex, msg.c);
        break;
      case 'lock':
        if (player.match && player.seatIndex !== null) player.match.lock(player.seatIndex);
        break;
      case 'emote':
        if (player.match && player.seatIndex !== null && typeof msg.e === 'number') {
          player.match.emote(player.seatIndex, msg.e);
        }
        break;
      case 'rematch':
        this.rematch(player);
        break;
      case 'cancel':
        this.leaveQueue(player);
        this.leaveRoom(player);
        send(player, { t: 'lobby' });
        break;
      case 'leave':
        this.leaveMatch(player);
        this.leaveQueue(player);
        this.leaveRoom(player);
        send(player, { t: 'lobby' });
        break;
      default:
        break;
    }
  }

  private hello(player: Player, msg: Extract<ClientMsg, { t: 'hello' }>): void {
    if (player.match && player.match.phase !== 'done') return;
    const token = cleanToken(msg.tok);
    const profile = stats.remember({
      token,
      handle: cleanHandle(msg.name),
      flag: cleanFlag(msg.flag),
      streak: num(msg.streak),
      best: num(msg.best),
      slain: num(msg.slain),
    });
    player.token = profile.token;
    player.name = profile.handle;
    player.flag = profile.flag;
    player.streak = profile.streak;
    player.best = profile.best;
    player.slain = profile.slain;
    if (!player.welcomed) {
      player.welcomed = true;
      stats.noteVisit(player.token);
      this.refreshOnline();
      send(player, {
        t: 'welcome',
        id: player.id,
        online: this.players.size,
        tok: player.token,
        name: player.name,
        flag: player.flag,
        streak: player.streak,
        best: player.best,
        slain: player.slain,
        tickers: stats.tickers,
      });
      this.broadcast({ t: 'presence', online: this.players.size }, player.ws);
      return;
    }
    send(player, {
      t: 'profile',
      name: player.name,
      flag: player.flag,
      streak: player.streak,
      best: player.best,
      slain: player.slain,
    });
  }

  private enqueue(player: Player): void {
    if (player.match && player.match.phase !== 'done') return;
    this.leaveRoom(player);
    if (this.queue.includes(player)) return;
    this.clearQueueTimer(player);
    const rival = this.queue.find((other) => other !== player && other.ws.readyState === 1 && !other.match);
    if (rival) {
      this.queue = this.queue.filter((other) => other !== rival);
      this.clearQueueTimer(rival);
      this.startMatch(rival, player);
      return;
    }
    this.queue.push(player);
    send(player, { t: 'queued' });
    player.queueTimer = setTimeout(() => {
      player.queueTimer = null;
      if (!this.queue.includes(player) || player.match) return;
      this.queue = this.queue.filter((other) => other !== player);
      this.startMatch(player, this.makeBot());
    }, QUEUE_MS);
  }

  private createRoom(player: Player): void {
    if (player.match && player.match.phase !== 'done') return;
    this.leaveQueue(player);
    this.leaveRoom(player);
    const code = this.makeCode();
    this.rooms.set(code, { code, host: player });
    player.roomCode = code;
    send(player, { t: 'room', code });
  }

  private joinRoom(player: Player, code: unknown): void {
    if (player.match && player.match.phase !== 'done') return;
    const roomCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
    const room = this.rooms.get(roomCode);
    if (!room) {
      send(player, { t: 'err', m: 'Room not found' });
      return;
    }
    if (room.host === player) {
      send(player, { t: 'room', code: room.code });
      return;
    }
    if (room.host.match && room.host.match.phase !== 'done') {
      send(player, { t: 'err', m: 'Room already started' });
      return;
    }
    if (room.host.ws.readyState !== 1) {
      this.rooms.delete(room.code);
      send(player, { t: 'err', m: 'Room not found' });
      return;
    }
    this.rooms.delete(room.code);
    room.host.roomCode = null;
    player.roomCode = null;
    this.leaveQueue(player);
    this.leaveQueue(room.host);
    this.startMatch(room.host, player);
  }

  private rematch(player: Player): void {
    const match = player.match;
    if (!match || match.phase !== 'done' || player.seatIndex === null) {
      send(player, { t: 'err', m: 'No duel to rematch' });
      return;
    }
    const oppIndex = (1 - player.seatIndex) as 0 | 1;
    const oppSeat = match.seats[oppIndex];
    if (oppSeat.bot) {
      player.wantsRematch = false;
      this.beginRematch(match);
      return;
    }
    const rival = this.playerById(oppSeat.id);
    if (!rival || rival.ws.readyState !== 1 || rival.match !== match) {
      send(player, { t: 'err', m: 'Rival dipped' });
      return;
    }
    player.wantsRematch = true;
    if (rival.wantsRematch) {
      player.wantsRematch = false;
      rival.wantsRematch = false;
      this.beginRematch(match);
      return;
    }
    send(player, { t: 'rematchWait' });
    send(rival, { t: 'rematchAsk' });
  }

  private beginRematch(match: Match): void {
    stats.activeMatches += 1;
    stats.totalDuels += 1;
    match.rematch();
  }

  private startMatch(a: Player | Seat, b: Player | Seat): void {
    const seatA = isPlayer(a) ? this.seatFromPlayer(a) : a;
    const seatB = isPlayer(b) ? this.seatFromPlayer(b) : b;
    const playerA = isPlayer(a) ? a : null;
    const playerB = isPlayer(b) ? b : null;
    const match = new Match(seatA, seatB, {
      onReveal: (live) => this.onReveal(live),
      onDone: (live) => this.onDone(live),
    });
    if (seatA.bot || seatB.bot) match.attachBot(seatA.bot ? 0 : 1);
    if (playerA) {
      playerA.match = match;
      playerA.seatIndex = 0;
      playerA.wantsRematch = false;
    }
    if (playerB) {
      playerB.match = match;
      playerB.seatIndex = 1;
      playerB.wantsRematch = false;
    }
    stats.activeMatches += 1;
    stats.totalDuels += 1;
    match.start();
  }

  private onReveal(match: Match): void {
    const last: RoundLog | undefined = match.logs[match.logs.length - 1];
    stats.totalRounds += 1;
    if (last) stats.totalFakeouts += (last.fake[0] ? 1 : 0) + (last.fake[1] ? 1 : 0);
  }

  private onDone(match: Match): void {
    stats.activeMatches = Math.max(0, stats.activeMatches - 1);
    const before: [number, number] = [match.seats[0].streak, match.seats[1].streak];
    let winner: 0 | 1 = match.winner === 1 ? 1 : 0;
    if (match.forfeit && match.winner !== null) winner = match.winner;

    if (match.forfeit) {
      const leaver = (1 - winner) as 0 | 1;
      match.seats[leaver].streak = 0;
    } else {
      for (const i of [0, 1] as const) {
        const seat = match.seats[i];
        const won = i === winner;
        if (won) {
          seat.streak += 1;
          seat.best = Math.max(seat.best, seat.streak);
          if (before[1 - i] >= 3) seat.slain = Math.max(seat.slain, before[1 - i]);
        } else {
          seat.streak = 0;
        }
      }
    }

    for (const i of [0, 1] as const) {
      const seat = match.seats[i];
      const won = i === winner;
      const shattered = !match.forfeit && won && before[1 - i] >= 3 ? before[1 - i] : 0;
      if (!seat.bot) this.syncHuman(seat);
      if (!seat.bot && won && !match.forfeit && shattered > 0) {
        const line = stats.shatterLine(seat.flag, seat.name, shattered);
        stats.pushTicker(line);
        this.broadcast({ t: 'ticker', text: line });
      } else if (!seat.bot && won && !match.forfeit && MILESTONES.has(seat.streak)) {
        const line = stats.streakLine(seat.flag, seat.name, seat.streak);
        stats.pushTicker(line);
        this.broadcast({ t: 'ticker', text: line });
      }
      const opp = match.seats[1 - i];
      seat.send({
        t: 'end',
        win: won,
        forfeit: match.forfeit,
        ys: match.scores[i],
        os: match.scores[1 - i],
        streak: seat.streak,
        best: seat.best,
        slain: seat.slain,
        oppStreak: before[1 - i],
        shattered,
        rounds: match.logs.map((log) => ({
          you: log.cards[i],
          opp: log.cards[1 - i],
          result: log.result === 'clash' ? 'clash' : log.result === (i === 0 ? 'a' : 'b') ? 'win' : 'lose',
        })),
        fakeouts: match.fakeouts[i],
        oppFake: match.fakeouts[1 - i],
        you: { name: seat.name, flag: seat.flag, streak: seat.streak },
        opp: { name: opp.name, flag: opp.flag, streak: opp.streak },
      });
    }
  }

  private syncHuman(seat: Seat): void {
    const player = this.playerById(seat.id);
    const profile = stats.get(seat.token);
    if (profile) {
      profile.handle = seat.name;
      profile.flag = seat.flag;
      profile.streak = seat.streak;
      profile.best = Math.max(profile.best, seat.best);
      profile.slain = seat.slain;
      stats.commit(profile);
    }
    if (!player) return;
    player.streak = seat.streak;
    player.best = Math.max(player.best, seat.best);
    player.slain = seat.slain;
    player.name = seat.name;
    player.flag = seat.flag;
  }

  private makeBot(): Seat {
    const streak = rolledStreak();
    return {
      id: `bot_${randomUUID()}`,
      token: '',
      name: randomHandle(),
      flag: randomFlag(),
      streak,
      best: streak,
      slain: Math.floor(Math.random() * 4),
      bot: true,
      connected: true,
      send: () => {},
    };
  }

  private seatFromPlayer(player: Player): Seat {
    return {
      id: player.id,
      token: player.token,
      name: player.name,
      flag: player.flag,
      streak: player.streak,
      best: player.best,
      slain: player.slain,
      bot: false,
      connected: true,
      send: (msg) => send(player, msg),
    };
  }

  private onClose(player: Player): void {
    this.players.delete(player.ws);
    this.leaveQueue(player);
    this.leaveRoom(player);
    const match = player.match;
    if (match && match.phase !== 'done' && player.seatIndex !== null) {
      const seat = match.seats[player.seatIndex];
      seat.connected = false;
      match.abort((1 - player.seatIndex) as 0 | 1);
    }
    player.match = null;
    this.refreshOnline();
    this.broadcast({ t: 'presence', online: this.players.size });
  }

  private leaveMatch(player: Player): void {
    const match = player.match;
    if (!match || player.seatIndex === null) {
      player.match = null;
      return;
    }
    if (match.phase !== 'done') {
      match.abort((1 - player.seatIndex) as 0 | 1);
    }
    player.match = null;
    player.seatIndex = null;
    player.wantsRematch = false;
  }

  private leaveQueue(player: Player): void {
    this.queue = this.queue.filter((other) => other !== player);
    this.clearQueueTimer(player);
  }

  private leaveRoom(player: Player): void {
    if (!player.roomCode) return;
    const room = this.rooms.get(player.roomCode);
    if (room?.host === player) this.rooms.delete(player.roomCode);
    player.roomCode = null;
  }

  private clearQueueTimer(player: Player): void {
    if (player.queueTimer) {
      clearTimeout(player.queueTimer);
      player.queueTimer = null;
    }
  }

  private makeCode(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 12; attempt += 1) {
      let code = '';
      for (let i = 0; i < 4; i += 1) code += alphabet[Math.floor(Math.random() * alphabet.length)];
      if (!this.rooms.has(code)) return code;
    }
    return randomUUID().slice(0, 4).toUpperCase();
  }

  private playerById(id: string): Player | undefined {
    for (const player of this.players.values()) {
      if (player.id === id) return player;
    }
    return undefined;
  }

  private refreshOnline(): void {
    stats.setOnline(this.players.size);
  }

  private broadcast(msg: object, except?: WebSocket): void {
    const data = JSON.stringify(msg);
    for (const player of this.players.values()) {
      if (player.ws === except) continue;
      if (player.ws.readyState === 1) player.ws.send(data);
    }
  }

  onlineTokens(): Set<string> {
    const tokens = new Set<string>();
    for (const player of this.players.values()) {
      if (player.welcomed && player.token) tokens.add(player.token);
    }
    return tokens;
  }
}

function isPlayer(value: Player | Seat): value is Player {
  return 'ws' in value;
}

function send(player: Player, msg: object): void {
  if (player.ws.readyState === 1) player.ws.send(JSON.stringify(msg));
}

function toText(data: unknown): string | null {
  if (typeof data === 'string') return data;
  if (Buffer.isBuffer(data)) return data.toString('utf8');
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  return null;
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function cleanToken(value: unknown): string {
  if (typeof value === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(value)) return value;
  return randomUUID();
}

function parseClient(text: string): ClientMsg | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object') return null;
  const msg = value as { t?: unknown; name?: unknown; flag?: unknown; tok?: unknown; streak?: unknown; best?: unknown; slain?: unknown; code?: unknown; c?: unknown; e?: unknown };
  switch (msg.t) {
    case 'hello':
      return { t: 'hello', name: msg.name, flag: msg.flag, tok: msg.tok, streak: msg.streak, best: msg.best, slain: msg.slain };
    case 'queue':
      return { t: 'queue' };
    case 'create':
      return { t: 'create' };
    case 'join':
      return { t: 'join', code: msg.code };
    case 'hover':
      return { t: 'hover', c: msg.c };
    case 'lock':
      return { t: 'lock' };
    case 'emote':
      return { t: 'emote', e: msg.e };
    case 'rematch':
      return { t: 'rematch' };
    case 'leave':
      return { t: 'leave' };
    case 'cancel':
      return { t: 'cancel' };
    default:
      return null;
  }
}

function rolledStreak(): number {
  const roll = Math.random();
  if (roll < 0.5) return Math.floor(Math.random() * 3);
  if (roll < 0.78) return 3 + Math.floor(Math.random() * 4);
  if (roll < 0.93) return 7 + Math.floor(Math.random() * 6);
  return 13 + Math.floor(Math.random() * 8);
}
