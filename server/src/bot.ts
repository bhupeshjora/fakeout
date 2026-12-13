import type { Match } from './match';
import { type Card, counterOf, otherCards, randomCard } from './rules';

type Personality = 'bait' | 'mirror' | 'ghost' | 'chaos';

/**
 * Lifelike bluff bot: delayed hovers, a guaranteed mid-round switch,
 * occasional early locks, and a late blind-window fake.
 */
export class BotBrain {
  private timers: NodeJS.Timeout[] = [];
  private current: Card = 'strike';
  private locked = false;
  private nextReactAt = 0;
  private readonly personality: Personality;

  constructor(
    private readonly match: Match,
    private readonly seat: 0 | 1,
  ) {
    const roll = Math.random();
    this.personality = roll < 0.3 ? 'bait' : roll < 0.55 ? 'mirror' : roll < 0.78 ? 'ghost' : 'chaos';
  }

  stop(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers = [];
  }

  onRound(duration: number): void {
    this.stop();
    this.locked = false;
    this.current = this.opening();
    const first = 180 + Math.random() * 520;
    this.at(first, () => this.hover(this.current));

    const alt = this.personality === 'bait' ? counterOf(counterOf(this.current)) : otherCards(this.current)[Math.floor(Math.random() * 2)];
    const second = first + 480 + Math.random() * 900;
    if (second < duration - 1500) {
      this.at(second, () => this.hover(alt));
    }

    const lockChance = this.personality === 'ghost' ? 0.58 : 0.26;
    if (Math.random() < lockChance) {
      const lockAt = Math.min(duration - 1700, second + 260 + Math.random() * 700);
      if (lockAt > second && lockAt > 400) {
        this.at(lockAt, () => this.lock());
      }
    }

    if (Math.random() < 0.72) {
      const late = duration - (180 + Math.random() * 780);
      this.at(Math.max(0, late), () => this.hover(otherCards(this.current)[Math.floor(Math.random() * 2)]));
    }

    if (Math.random() < 0.55) {
      this.at(700 + Math.random() * Math.max(400, duration - 1200), () => {
        this.match.emote(this.seat, Math.floor(Math.random() * 4));
      });
    }
  }

  /** Called when the opponent's telegraphed card changes. */
  react(card: Card): void {
    if (this.locked) return;
    const now = Date.now();
    if (now < this.nextReactAt) return;
    if (this.personality === 'ghost' && Math.random() < 0.6) return;
    if (Math.random() > 0.5) return;
    this.nextReactAt = now + 650;
    const choice = this.personality === 'mirror' ? card : this.personality === 'chaos' ? randomCard() : counterOf(card);
    this.at(160 + Math.random() * 420, () => this.hover(choice));
  }

  private opening(): Card {
    if (this.personality === 'ghost') return Math.random() < 0.7 ? 'shield' : randomCard();
    if (this.personality === 'bait') return Math.random() < 0.6 ? 'strike' : randomCard();
    return randomCard();
  }

  private hover(card: Card): void {
    if (this.locked) return;
    this.current = card;
    this.match.hover(this.seat, card);
  }

  private lock(): void {
    if (this.locked) return;
    this.match.lock(this.seat);
    this.locked = true;
  }

  private at(ms: number, fn: () => void): void {
    this.timers.push(setTimeout(fn, Math.max(0, ms)));
  }
}
