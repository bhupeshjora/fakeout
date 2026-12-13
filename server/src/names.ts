const ADJECTIVES = [
  'Sly', 'Swift', 'Icy', 'Bold', 'Neon', 'Crimson', 'Shadow', 'Velvet', 'Rapid', 'Lucky',
  'Wicked', 'Silent', 'Cosmic', 'Fuzzy', 'Rogue', 'Prime', 'Wild', 'Noble', 'Sharp', 'Dusty',
  'Vivid', 'Quiet', 'Iron', 'Lunar', 'Amber', 'Glitch', 'Hollow', 'Brisk', 'Clever', 'Midnight',
];

const ANIMALS = [
  'Fox', 'Viper', 'Wolf', 'Raven', 'Lynx', 'Hawk', 'Orca', 'Moth', 'Puma', 'Cobra',
  'Drake', 'Otter', 'Falcon', 'Tiger', 'Ghost', 'Jackal', 'Mamba', 'Koi', 'Wasp', 'Yak',
  'Heron', 'Bison', 'Crane', 'Newt', 'Stag', 'Mink', 'Crow', 'Eel', 'Boar', 'Lark',
];

const FLAGS = [
  'US', 'BR', 'KR', 'JP', 'GB', 'FR', 'DE', 'IN', 'MX', 'CA', 'AU', 'ES', 'IT', 'NG', 'ZA',
  'SE', 'NL', 'PL', 'AR', 'CL', 'PT', 'IE', 'NZ', 'SG', 'PH', 'ID', 'TH', 'VN', 'TR', 'EG',
];

export function randomHandle(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const animal = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
  const n = 10 + Math.floor(Math.random() * 90);
  return `${adj}${animal}${n}`;
}

export function randomFlag(): string {
  return FLAGS[Math.floor(Math.random() * FLAGS.length)];
}

export function cleanHandle(input: unknown): string {
  const raw = typeof input === 'string' ? input : '';
  const trimmed = raw.replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 16);
  return trimmed.length >= 2 ? trimmed : randomHandle();
}

export function cleanFlag(input: unknown): string {
  if (typeof input !== 'string') return 'US';
  const code = input.toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : 'US';
}

export function flagEmoji(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return '🏳️';
  return String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0)));
}
