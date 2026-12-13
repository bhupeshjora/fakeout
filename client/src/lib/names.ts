const ADJECTIVES = ['Sly', 'Swift', 'Icy', 'Bold', 'Neon', 'Crimson', 'Shadow', 'Velvet', 'Rapid', 'Lucky', 'Wicked', 'Silent', 'Cosmic', 'Rogue', 'Prime', 'Wild', 'Sharp', 'Glitch', 'Amber', 'Lunar'];
const ANIMALS = ['Fox', 'Viper', 'Wolf', 'Raven', 'Lynx', 'Hawk', 'Orca', 'Moth', 'Puma', 'Cobra', 'Drake', 'Otter', 'Falcon', 'Tiger', 'Ghost', 'Jackal', 'Mamba', 'Koi', 'Wasp', 'Heron'];

export function randomHandle(): string {
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  const animal = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
  const n = 10 + Math.floor(Math.random() * 90);
  return `${adj}${animal}${n}`;
}

export function cleanHandle(input: string): string {
  return input.replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 16);
}
