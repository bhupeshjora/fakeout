import { useEffect, useRef, useState } from 'react';
import { PlayerBits, TopBar } from '../components/Chrome';
import { sfx } from '../lib/audio';
import { CardIcon } from '../lib/icons';
import { CARD_META, CARD_ORDER, EMOTES, type Card } from '../lib/types';
import { useGame } from '../state';

export function Duel() {
  const game = useGame();
  const duel = game.duel;
  const [now, setNow] = useState(() => performance.now());
  const endsAt = duel?.endsAt ?? 0;
  const revealing = Boolean(duel?.reveal);
  const endsRef = useRef(endsAt);
  const revealRef = useRef(revealing);
  endsRef.current = endsAt;
  revealRef.current = revealing;

  useEffect(() => {
    let frame = 0;
    const loop = () => {
      const t = performance.now();
      setNow(t);
      const remain = Math.max(0, endsRef.current - t);
      sfx.updateTicks(remain, !revealRef.current);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
      if (event.key === '1') game.hover('strike');
      else if (event.key === '2') game.hover('steal');
      else if (event.key === '3') game.hover('shield');
      else if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        game.lock();
      } else if (event.key === 'q') game.emote(0);
      else if (event.key === 'w') game.emote(1);
      else if (event.key === 'e') game.emote(2);
      else if (event.key === 'r') game.emote(3);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [game]);

  if (!duel) return null;

  const remain = Math.max(0, endsAt - now);
  const shroud = !duel.reveal && (duel.blind || remain <= 1000 || duel.oppLocked);
  const shatter = Boolean(duel.reveal && duel.reveal.result === 'win' && duel.reveal.ys >= 2 && duel.opp.streak >= 3);
  const status = statusLine(duel, shroud, shatter);
  const seconds = (remain / 1000).toFixed(1);

  return (
    <div data-page="duel" data-blind={shroud ? '1' : '0'} className={`mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-2 px-3 py-3 ${shatter ? 'shake' : ''}`}>
      <TopBar
        linked={false}
        center={(
          <div data-ui="timer" className={`font-mono text-2xl font-semibold leading-none ${remain <= 2000 ? 'text-strike' : 'text-paper'}`}>
            {seconds}
          </div>
        )}
      />

      <section data-ui="versus" className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-lg border border-line bg-ink px-2 py-2">
        <div data-ui="you-chip" className="flex min-w-0 items-center gap-1.5 text-sm font-semibold">
          <PlayerBits flag={duel.you.flag} name={duel.you.name} streak={duel.you.streak} />
          {duel.emoteYou !== null && <span aria-hidden>{EMOTES[duel.emoteYou] ?? ''}</span>}
        </div>
        <span data-ui="vs" className="font-mono text-[11px] text-mist">VS</span>
        <div data-ui="opp-chip" className="flex min-w-0 items-center justify-end gap-1.5 text-sm font-semibold">
          {duel.emoteOpp !== null && <span aria-hidden>{EMOTES[duel.emoteOpp] ?? ''}</span>}
          <PlayerBits flag={duel.opp.flag} name={duel.opp.name} streak={duel.opp.streak} />
        </div>
      </section>

      <section data-ui="score" className="flex items-center justify-center gap-4">
        <span data-ui="ys" className="font-mono text-3xl font-semibold">{duel.ys}</span>
        <span data-ui="score-label" className="font-mono text-[10px] uppercase tracking-widest text-mist">First to 2</span>
        <span data-ui="os" className="font-mono text-3xl font-semibold">{duel.os}</span>
      </section>

      <p data-ui="status" className={`text-center font-display text-sm font-bold tracking-wide ${shatter ? 'text-strike' : shroud ? 'text-shield' : 'text-paper'}`}>
        {status}
      </p>

      <section data-ui="opp-row" className="flex flex-col gap-2">
        <p data-ui="opp-label" className="font-mono text-[10px] uppercase tracking-widest text-mist">Their tell</p>
        <div data-ui="opp-cards" className="grid grid-cols-3 gap-2">
          {CARD_ORDER.map((card) => {
            const shown = duel.reveal?.opp ?? (shroud ? null : duel.oppCard);
            const lit = shown === card;
            return (
              <div
                key={card}
                data-ui={`opp-${card}`}
                data-state={shroud ? 'shrouded' : lit ? 'lit' : 'idle'}
                className={cardClass(card, lit, shroud, 'h-[72px]')}
              >
                {shroud ? <Back /> : <Face card={card} compact lit={lit} />}
                {lit && duel.switched && !duel.reveal && (
                  <span className="switched-flash absolute bottom-1 left-1 right-1 text-center font-mono text-[9px] uppercase tracking-widest text-paper">
                    Switched
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section data-ui="you-row" className="flex flex-col gap-2">
        <p data-ui="you-label" className="font-mono text-[10px] uppercase tracking-widest text-mist">Your play · 1 2 3</p>
        <div data-ui="your-cards" className="grid grid-cols-3 gap-2">
          {CARD_ORDER.map((card) => {
            const chosen = (duel.reveal?.you ?? duel.yourCard) === card;
            return (
              <button
                key={card}
                data-ui={`you-${card}`}
                type="button"
                disabled={duel.youLocked || Boolean(duel.reveal)}
                aria-pressed={chosen}
                onClick={() => game.hover(card)}
                className={`${cardClass(card, chosen, false, 'h-[100px]')} card-tilt`}
              >
                <Face card={card} lit={chosen} />
                {duel.youLocked && chosen && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/60 font-display text-xs font-bold tracking-widest text-paper">
                    LOCKED 🔒
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <button
        data-ui="lock"
        type="button"
        onClick={game.lock}
        disabled={!duel.yourCard || duel.youLocked || Boolean(duel.reveal)}
        className="h-11 rounded-lg bg-paper font-display text-base font-bold tracking-wide text-obsidian disabled:opacity-40"
      >
        {duel.youLocked ? 'LOCKED' : 'LOCK IN'}
      </button>

      <div data-ui="emotes" className="grid grid-cols-4 gap-2">
        {EMOTES.map((emoji, index) => (
          <button
            key={emoji}
            data-ui={`emote-${index}`}
            type="button"
            onClick={() => game.emote(index)}
            className="h-9 rounded-md border border-line bg-ink text-lg"
            aria-label={`Emote ${emoji}`}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

function statusLine(duel: NonNullable<ReturnType<typeof useGame>['duel']>, shroud: boolean, shatter: boolean): string {
  if (shatter) return 'STREAK SHATTERED 💥';
  if (duel.reveal?.result === 'clash') return 'CLASH — SUDDEN DEATH';
  if (duel.reveal?.fake && duel.reveal.result === 'win') return 'FAKEOUT';
  if (duel.reveal?.result === 'win') return 'POINT';
  if (duel.reveal?.result === 'lose') return 'READ';
  if (shroud) return 'BLIND WINDOW';
  if (duel.youLocked) return 'LOCKED 🔒';
  if (duel.clash) return `SUDDEN DEATH · ROUND ${duel.round}`;
  return `ROUND ${duel.round}`;
}

function cardClass(card: Card, lit: boolean, shroud: boolean, height: string): string {
  const tone = lit && !shroud
    ? card === 'strike'
      ? 'border-strike text-strike shadow-strike'
      : card === 'steal'
        ? 'border-steal text-steal shadow-steal'
        : 'border-shield text-shield shadow-shield'
    : 'border-line text-mist';
  const back = shroud ? 'bg-[repeating-linear-gradient(135deg,#14141c_0_8px,#0e0e14_8px_16px)]' : 'bg-obsidian';
  return `relative flex ${height} flex-col items-center justify-center overflow-hidden rounded-lg border ${tone} ${back}`;
}

function Face({ card, lit, compact = false }: { card: Card; lit: boolean; compact?: boolean }) {
  const meta = CARD_META[card];
  return (
    <>
      <span className={compact ? 'text-base' : 'text-xl'} aria-hidden>{meta.emoji}</span>
      <CardIcon card={card} className={compact ? 'h-5 w-5' : 'h-7 w-7'} />
      <span className={`font-display font-bold tracking-widest ${compact ? 'text-[10px]' : 'text-xs'} ${lit ? '' : 'text-paper'}`}>
        {meta.label}
      </span>
    </>
  );
}

function Back() {
  return <span className="font-mono text-[10px] uppercase tracking-widest text-mist">Hidden</span>;
}
