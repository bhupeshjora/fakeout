export type Card = 'strike' | 'steal' | 'shield';

export const CARDS: readonly Card[] = ['strike', 'steal', 'shield'];

export function isCard(value: unknown): value is Card {
  return value === 'strike' || value === 'steal' || value === 'shield';
}

/** STRIKE beats STEAL, STEAL beats SHIELD, SHIELD beats STRIKE. */
export function beats(a: Card, b: Card): boolean {
  return (
    (a === 'strike' && b === 'steal') ||
    (a === 'steal' && b === 'shield') ||
    (a === 'shield' && b === 'strike')
  );
}

export function judge(a: Card, b: Card): 'a' | 'b' | 'clash' {
  if (a === b) return 'clash';
  return beats(a, b) ? 'a' : 'b';
}

export function counterOf(card: Card): Card {
  if (card === 'strike') return 'shield';
  if (card === 'steal') return 'strike';
  return 'steal';
}

export function otherCards(card: Card): Card[] {
  return CARDS.filter((c) => c !== card);
}

/**
 * A fakeout is a switch away from the card telegraphed at the start of the
 * final 2 seconds, when that different card wins the round.
 */
export function isFakeout(shown: Card | null, finalCard: Card, switched: boolean, won: boolean): boolean {
  return Boolean(won && switched && shown && finalCard !== shown);
}

export function randomCard(): Card {
  return CARDS[Math.floor(Math.random() * CARDS.length)];
}
