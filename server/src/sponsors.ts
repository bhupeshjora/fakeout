export type SponsorId = 'ribbon' | 'rail' | 'result' | 'footer';

export interface SponsorSpot {
  id: SponsorId;
  eyebrow: string;
  title: string;
  href: string;
  open: boolean;
}

const TALLY = 'https://tally.so/r/rDlJ9p';

const DEFAULTS: SponsorSpot[] = [
  {
    id: 'ribbon',
    eyebrow: 'Sponsor',
    title: 'Open sponsor spot — put your brand on the live ribbon',
    href: TALLY,
    open: true,
  },
  {
    id: 'rail',
    eyebrow: 'Sponsor',
    title: 'Open sponsor spot — side rail seen by every rival',
    href: TALLY,
    open: true,
  },
  {
    id: 'result',
    eyebrow: 'Sponsor',
    title: 'Open sponsor spot — own the result card',
    href: TALLY,
    open: true,
  },
  {
    id: 'footer',
    eyebrow: 'Sponsor',
    title: 'Open sponsor spot',
    href: TALLY,
    open: true,
  },
];

const IDS: SponsorId[] = ['ribbon', 'rail', 'result', 'footer'];

function isId(value: unknown): value is SponsorId {
  return value === 'ribbon' || value === 'rail' || value === 'result' || value === 'footer';
}

function safeHref(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return fallback;
    return url.toString();
  } catch {
    return fallback;
  }
}

export function loadSponsors(): SponsorSpot[] {
  const raw = process.env.SPONSORS_JSON;
  if (!raw) return DEFAULTS.map((spot) => ({ ...spot }));
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return DEFAULTS.map((spot) => ({ ...spot }));
  }
  if (!Array.isArray(parsed)) return DEFAULTS.map((spot) => ({ ...spot }));

  const overrides = new Map<SponsorId, Partial<SponsorSpot>>();
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    if (!isId(record.id)) continue;
    overrides.set(record.id, {
      eyebrow: typeof record.eyebrow === 'string' ? record.eyebrow.slice(0, 40) : undefined,
      title: typeof record.title === 'string' ? record.title.slice(0, 120) : undefined,
      href: typeof record.href === 'string' ? record.href : undefined,
    });
  }

  return IDS.map((id) => {
    const base = DEFAULTS.find((spot) => spot.id === id)!;
    const over = overrides.get(id);
    if (!over) return { ...base };
    const href = safeHref(over.href, base.href);
    const title = over.title?.trim() || base.title;
    const eyebrow = over.eyebrow?.trim() || base.eyebrow;
    const open = href === TALLY && title === base.title;
    return { id, eyebrow, title, href, open };
  });
}
