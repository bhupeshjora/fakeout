import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { flagEmoji } from '../lib/flags';
import type { SponsorSpot } from '../lib/types';
import { useGame } from '../state';

export function TopBar({ linked = true, center }: { linked?: boolean; center?: ReactNode }) {
  const { online, profile, toggleMute } = useGame();
  return (
    <header data-ui="topbar" className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
      {linked ? (
        <Link data-ui="logo" to="/" className="font-display text-lg font-bold tracking-tight text-paper">
          FAKEOUT
        </Link>
      ) : (
        <span data-ui="logo" className="font-display text-lg font-bold tracking-tight text-paper">
          FAKEOUT
        </span>
      )}
      <div data-ui="top-center" className="min-w-0 text-center">
        {center ?? (
          <span data-ui="presence" className="font-mono text-[11px] uppercase tracking-widest text-mist">
            {online} online
          </span>
        )}
      </div>
      <button
        data-ui="mute"
        type="button"
        onClick={toggleMute}
        className="justify-self-end rounded-md border border-line bg-ink px-2 py-1 font-mono text-[11px] uppercase tracking-widest text-mist"
        aria-pressed={profile.muted}
      >
        {profile.muted ? 'Muted' : 'Sound'}
      </button>
    </header>
  );
}

export function SponsorLink({
  spot,
  layout,
  className,
}: {
  spot: SponsorSpot;
  layout: string;
  className: string;
}) {
  return (
    <a
      data-ui={`sponsor-${spot.id}-${layout}`}
      data-sponsor={spot.id}
      href={spot.href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-steal">{spot.eyebrow}</span>
      <span className="truncate font-display text-sm font-semibold text-paper">{spot.title}</span>
    </a>
  );
}

export function Ticker() {
  const { tickers, tickerIndex } = useGame();
  const line = tickers.length ? tickers[tickerIndex % tickers.length] : 'The arena is quiet — shatter the first streak.';
  return (
    <div data-ui="ticker" className="truncate rounded-md border border-line bg-ink px-3 py-2 font-mono text-xs text-mist">
      {line}
    </div>
  );
}

export function Footer() {
  const { sponsors } = useGame();
  const footer = sponsors.find((spot) => spot.id === 'footer') ?? sponsors[0];
  return (
    <footer data-ui="footer" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4 text-sm text-mist">
      <span data-ui="footer-brand" className="font-display font-bold text-paper">FAKEOUT</span>
      <Link data-ui="link-about" to="/about" className="hover:text-paper">About</Link>
      <Link data-ui="link-privacy" to="/privacy" className="hover:text-paper">Privacy</Link>
      <Link data-ui="link-terms" to="/terms" className="hover:text-paper">Terms</Link>
      <Link data-ui="link-stats" to="/stats" className="hover:text-paper">Stats</Link>
      <SponsorLink
        spot={footer}
        layout="footer"
        className="inline-flex max-w-full items-center gap-2 rounded-full border border-line px-3 py-1"
      />
    </footer>
  );
}

export function PlayerBits({ flag, name, streak }: { flag: string; name: string; streak: number }) {
  return (
    <>
      <span className="shrink-0 text-base" aria-hidden>{flagEmoji(flag)}</span>
      <span className="min-w-0 truncate">{name}</span>
      <span className="shrink-0 font-mono text-xs text-steal">🔥{streak}</span>
    </>
  );
}
