export type Card = 'strike' | 'steal' | 'shield';

export interface PublicPlayer {
  name: string;
  flag: string;
  streak: number;
}

export interface RoundView {
  you: Card;
  opp: Card;
  result: 'win' | 'lose' | 'clash';
}

export interface Profile {
  tok: string;
  name: string;
  flag: string;
  flagPicked: boolean;
  streak: number;
  best: number;
  slain: number;
  muted: boolean;
}

export interface SponsorSpot {
  id: 'ribbon' | 'rail' | 'result' | 'footer';
  eyebrow: string;
  title: string;
  href: string;
  open: boolean;
}

export interface DuelState {
  round: number;
  ys: number;
  os: number;
  endsAt: number;
  clash: boolean;
  blind: boolean;
  you: PublicPlayer;
  opp: PublicPlayer;
  yourCard: Card | null;
  oppCard: Card | null;
  youLocked: boolean;
  oppLocked: boolean;
  switched: boolean;
  reveal: {
    you: Card;
    opp: Card;
    result: 'win' | 'lose' | 'clash';
    fake: boolean;
    ys: number;
    os: number;
  } | null;
  emoteYou: number | null;
  emoteOpp: number | null;
  rematchWait: boolean;
  rematchAsk: boolean;
}

export interface ResultState {
  win: boolean;
  forfeit: boolean;
  ys: number;
  os: number;
  streak: number;
  best: number;
  slain: number;
  oppStreak: number;
  shattered: number;
  rounds: RoundView[];
  fakeouts: number;
  oppFake: number;
  you: PublicPlayer;
  opp: PublicPlayer;
  rematchWait: boolean;
  rematchAsk: boolean;
}

export const TALLY = 'https://tally.so/r/rDlJ9p';

export const DEFAULT_SPONSORS: SponsorSpot[] = [
  { id: 'ribbon', eyebrow: 'Sponsor', title: 'Open sponsor spot — put your brand on the live ribbon', href: TALLY, open: true },
  { id: 'rail', eyebrow: 'Sponsor', title: 'Open sponsor spot — side rail seen by every rival', href: TALLY, open: true },
  { id: 'result', eyebrow: 'Sponsor', title: 'Open sponsor spot — own the result card', href: TALLY, open: true },
  { id: 'footer', eyebrow: 'Sponsor', title: 'Open sponsor spot', href: TALLY, open: true },
];

export const EMOTES = ['😏', '💀', '🧢', '🔥'] as const;

export const CARD_ORDER: Card[] = ['strike', 'steal', 'shield'];

export const CARD_META: Record<Card, { label: string; emoji: string; beats: string; text: string }> = {
  strike: { label: 'STRIKE', emoji: '⚔️', beats: 'STEAL', text: 'text-strike' },
  steal: { label: 'STEAL', emoji: '🦝', beats: 'SHIELD', text: 'text-steal' },
  shield: { label: 'SHIELD', emoji: '🛡️', beats: 'STRIKE', text: 'text-shield' },
};
