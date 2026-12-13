import type { Card } from './types';

export function CardIcon({ card, className = 'h-7 w-7' }: { card: Card; className?: string }) {
  if (card === 'strike') {
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden>
        <path d="M10 36 L34 12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        <path d="M10 16 L16 10 L20 18" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
        <path d="M28 30 L38 34 L32 40" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
      </svg>
    );
  }
  if (card === 'steal') {
    return (
      <svg viewBox="0 0 48 48" className={className} aria-hidden>
        <circle cx="24" cy="26" r="12" fill="none" stroke="currentColor" strokeWidth="3" />
        <circle cx="20" cy="25" r="1.8" fill="currentColor" />
        <circle cx="28" cy="25" r="1.8" fill="currentColor" />
        <path d="M16 16 L10 8 M32 16 L38 8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path d="M24 8 L38 14 L35 28 Q24 40 13 28 L10 14 Z" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
}
