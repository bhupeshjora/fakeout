import { BotBrain } from './bot';
import { type Card, isFakeout, judge, randomCard } from './rules';

export interface PublicPlayer {
  name: string;
  flag: string;
  streak: number;
}

export interface Seat {
  id: string;
  token: string;
  name: string;
  flag: string;
  streak: number;
  best: number;
  slain: number;
  bot: boolean;
  connected: boolean;
  send: (msg: object) => void;
}

export interface RoundLog {
  cards: [Card, Card];
  result: 'a' | 'b' | 'clash';
  fake: [boolean, boolean];
}

export interface MatchHooks {
  onReveal: (match: Match) => void;
  onDone: (match: Match) => void;
}

const ROUND_MS = 8000;
const CLASH_MS = 4000;
const BLIND_MS = 1000;
const FAKE_WINDOW_MS = 2000;
const REVEAL_MS = 1400;
const CLASH_REVEAL_MS = 900;
const SNAP_MS = 500;
const HOVER_MS = 50;
const EMOTE_MS = 1200;

export class Match {
  readonly id = Math.random().toString(36).slice(2, 10);
  readonly seats: [Seat, Seat];
  scores: [number, number] = [0, 0];
  fakeouts: [number, number] = [0, 0];
  logs: RoundLog[] = [];
  round = 0;
  clashRound = false;
  phase: 'live' | 'reveal' | 'done' = 'live';
  forfeit = false;
  winner: 0 | 1 | null = null;
  sel: [Card | null, Card | null] = [null, null];
  private locked: [boolean, boolean] = [false, false];
  private shown: [Card | null, Card | null] = [null, null];
  private switched: [boolean, boolean] = [false, false];
  private snapshotted = false;
  private blind = false;
  private endsAt = 0;
  private timers: NodeJS.Timeout[] = [];
  private lastBroadcast: [Card | null, Card | null] = [null, null];
  private hoverTimers: [NodeJS.Timeout | null, NodeJS.Timeout | null] = [null, null];
  private lastHoverAt: [number, number] = [0, 0];
  private lastEmoteAt: [number, number] = [0, 0];
  private bot: BotBrain | null = null;
  private readonly hooks: MatchHooks;

  constructor(a: Seat, b: Seat, hooks: MatchHooks) {
    this.seats = [a, b];
    this.hooks = hooks;
  }

  attachBot(seat: 0 | 1): void {
    this.bot = new BotBrain(this, seat);
  }

  start(): void {
    this.startRound(false);
  }

  stop(): void {
    this.clearRoundTimers();
    this.clearHoverTimers();
    this.bot?.stop();
  }

  hover(i: 0 | 1, card: Card): void {
    if (this.phase !== 'live' || this.locked[i]) return;
    if (this.sel[i] === card) return;
    this.sel[i] = card;
    if (this.snapshotted && this.shown[i] && card !== this.shown[i]) this.switched[i] = true;
    if (this.blind) return;
    this.queueHover(i);
  }

  lock(i: 0 | 1): void {
    if (this.phase !== 'live' || this.locked[i]) return;
    if (!this.sel[i]) return;
    this.locked[i] = true;
    this.dropHover(i);
    this.seats[i].send({ t: 'lock', who: 'you' });
    this.seats[1 - i].send({ t: 'lock', who: 'opp' });
    if (this.locked[0] && this.locked[1]) {
      const soon = Date.now() + SNAP_MS;
      if (soon < this.endsAt) {
        this.endsAt = soon;
        this.arm(this.endsAt);
        const snap = { t: 'snap', ms: SNAP_MS };
        this.seats[0].send(snap);
        this.seats[1].send(snap);
      }
    }
  }

  emote(i: 0 | 1, emojiIndex: number): void {
    if (this.phase === 'done') return;
    if (!Number.isInteger(emojiIndex) || emojiIndex < 0 || emojiIndex > 3) return;
    const now = Date.now();
    if (now - this.lastEmoteAt[i] < EMOTE_MS) return;
    this.lastEmoteAt[i] = now;
    this.seats[i].send({ t: 'emote', who: 'you', e: emojiIndex });
    this.seats[1 - i].send({ t: 'emote', who: 'opp', e: emojiIndex });
  }

  abort(winner: 0 | 1): void {
    if (this.phase === 'done') return;
    this.forfeit = true;
    this.winner = winner;
    this.phase = 'done';
    this.stop();
    this.hooks.onDone(this);
  }

  rematch(): void {
    this.scores = [0, 0];
    this.fakeouts = [0, 0];
    this.logs = [];
    this.round = 0;
    this.forfeit = false;
    this.winner = null;
    this.phase = 'live';
    this.startRound(false);
  }

  private startRound(clash: boolean): void {
    this.clearRoundTimers();
    this.clearHoverTimers();
    this.phase = 'live';
    this.round += 1;
    this.clashRound = clash;
    this.sel = [null, null];
    this.locked = [false, false];
    this.shown = [null, null];
    this.switched = [false, false];
    this.snapshotted = false;
    this.blind = false;
    this.lastBroadcast = [null, null];
    const duration = clash ? CLASH_MS : ROUND_MS;
    this.endsAt = Date.now() + duration;
    for (let i = 0; i < 2; i++) {
      const you = this.seats[i];
      const opp = this.seats[1 - i];
      you.send({
        t: 'round',
        n: this.round,
        ms: duration,
        clash,
        ys: this.scores[i],
        os: this.scores[1 - i],
        you: pub(you),
        opp: pub(opp),
      });
    }
    this.arm(this.endsAt);
    this.bot?.onRound(duration);
  }

  private queueHover(i: 0 | 1): void {
    const now = Date.now();
    const wait = HOVER_MS - (now - this.lastHoverAt[i]);
    if (wait <= 0) {
      this.dropHover(i);
      this.flushHover(i);
      return;
    }
    if (this.hoverTimers[i]) return;
    this.hoverTimers[i] = setTimeout(() => {
      this.hoverTimers[i] = null;
      this.flushHover(i);
    }, wait);
  }

  private flushHover(i: 0 | 1): void {
    if (this.phase !== 'live' || this.blind || this.locked[i]) return;
    const card = this.sel[i];
    if (!card || card === this.lastBroadcast[i]) return;
    const switched = this.lastBroadcast[i] !== null;
    this.lastBroadcast[i] = card;
    this.lastHoverAt[i] = Date.now();
    this.seats[1 - i].send({ t: 'opp', c: card, sw: switched });
    if (this.bot && this.seats[i].bot === false) this.bot.react(card);
  }

  private dropHover(i: 0 | 1): void {
    if (this.hoverTimers[i]) {
      clearTimeout(this.hoverTimers[i]!);
      this.hoverTimers[i] = null;
    }
  }

  private clearHoverTimers(): void {
    this.dropHover(0);
    this.dropHover(1);
  }

  private clearRoundTimers(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers = [];
  }

  private arm(endAt: number): void {
    this.clearRoundTimers();
    const now = Date.now();
    const snapIn = endAt - FAKE_WINDOW_MS - now;
    const blindIn = endAt - BLIND_MS - now;
    const endIn = endAt - now;
    if (!this.snapshotted) {
      if (snapIn <= 0) this.takeSnapshot();
      else this.timers.push(setTimeout(() => this.takeSnapshot(), snapIn));
    }
    if (!this.blind) {
      if (blindIn <= 0) this.enterBlind();
      else this.timers.push(setTimeout(() => this.enterBlind(), blindIn));
    }
    this.timers.push(setTimeout(() => this.resolveRound(), Math.max(0, endIn)));
  }

  private takeSnapshot(): void {
    if (this.snapshotted || this.phase !== 'live') return;
    this.snapshotted = true;
    this.shown = [this.sel[0], this.sel[1]];
  }

  private enterBlind(): void {
    if (this.blind || this.phase !== 'live') return;
    this.blind = true;
    this.clearHoverTimers();
    this.seats[0].send({ t: 'blind' });
    this.seats[1].send({ t: 'blind' });
  }

  private resolveRound(): void {
    if (this.phase !== 'live') return;
    this.phase = 'reveal';
    this.clearRoundTimers();
    this.clearHoverTimers();
    if (!this.sel[0]) this.sel[0] = randomCard();
    if (!this.sel[1]) this.sel[1] = randomCard();
    const a = this.sel[0];
    const b = this.sel[1];
    const result = judge(a, b);
    const fake: [boolean, boolean] = [false, false];
    if (result === 'a') {
      this.scores[0] += 1;
      fake[0] = isFakeout(this.shown[0], a, this.switched[0], true);
      if (fake[0]) this.fakeouts[0] += 1;
    } else if (result === 'b') {
      this.scores[1] += 1;
      fake[1] = isFakeout(this.shown[1], b, this.switched[1], true);
      if (fake[1]) this.fakeouts[1] += 1;
    }
    this.logs.push({ cards: [a, b], result, fake });
    for (let i = 0; i < 2; i += 1) {
      const youCard = i === 0 ? a : b;
      const oppCard = i === 0 ? b : a;
      const view = result === 'clash' ? 'clash' : result === (i === 0 ? 'a' : 'b') ? 'win' : 'lose';
      this.seats[i].send({
        t: 'reveal',
        you: youCard,
        opp: oppCard,
        result: view,
        ys: this.scores[i],
        os: this.scores[1 - i],
        fake: fake[i],
      });
    }
    this.hooks.onReveal(this);
    const delay = result === 'clash' ? CLASH_REVEAL_MS : REVEAL_MS;
    this.timers.push(
      setTimeout(() => {
        const reached = this.scores[0] >= 2 || this.scores[1] >= 2;
        if (reached || this.round >= 16) this.finish();
        else this.startRound(result === 'clash');
      }, delay),
    );
  }

  private finish(): void {
    if (this.phase === 'done') return;
    this.phase = 'done';
    this.winner = this.scores[0] === this.scores[1] ? (Math.random() < 0.5 ? 0 : 1) : this.scores[0] > this.scores[1] ? 0 : 1;
    this.stop();
    this.hooks.onDone(this);
  }
}

function pub(seat: Seat): PublicPlayer {
  return { name: seat.name, flag: seat.flag, streak: seat.streak };
}
