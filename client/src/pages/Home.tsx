import { useEffect, useState } from 'react';
import { COUNTRIES, countryName, flagEmoji } from '../lib/flags';
import { CARD_META, CARD_ORDER } from '../lib/types';
import { Footer, SponsorLink, Ticker, TopBar } from '../components/Chrome';
import { useGame } from '../state';

interface BoardRow {
  handle: string;
  flag: string;
  streak: number;
  slain: number;
}

export function Home() {
  const game = useGame();
  const ribbon = game.sponsors.find((spot) => spot.id === 'ribbon');
  const rail = game.sponsors.find((spot) => spot.id === 'rail');
  const [board, setBoard] = useState<{ active: BoardRow[]; daily: BoardRow[] }>({ active: [], daily: [] });

  useEffect(() => {
    if (game.view === 'duel' || game.view === 'result') return;
    let dead = false;
    const pull = () => {
      fetch('/api/leaderboard')
        .then((res) => res.json())
        .then((body: { active?: BoardRow[]; daily?: BoardRow[] }) => {
          if (dead) return;
          setBoard({ active: body.active ?? [], daily: body.daily ?? [] });
        })
        .catch(() => undefined);
    };
    pull();
    const id = window.setInterval(pull, 15000);
    return () => {
      dead = true;
      window.clearInterval(id);
    };
  }, [game.view]);

  const roomLink = game.roomCode ? `${window.location.origin}/?room=${game.roomCode}` : '';
  const flagChoices = COUNTRIES.some((c) => c.code === game.profile.flag)
    ? COUNTRIES
    : [{ code: game.profile.flag, name: game.profile.flag }, ...COUNTRIES];

  return (
    <div data-page="lobby" className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-3 py-3">
      <TopBar />
      <Ticker />
      {ribbon && (
        <SponsorLink
          spot={ribbon}
          layout="ribbon"
          className="flex min-w-0 items-center gap-3 rounded-md border border-strike/40 bg-ink px-3 py-2"
        />
      )}

      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_280px]">
        <section data-ui="hero" className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-ink p-3 sm:p-4">
          <p data-ui="kicker" className="font-mono text-[11px] uppercase tracking-[0.22em] text-shield">
            Live bluffing duel
          </p>
          <h1 data-ui="title" className="font-display text-5xl font-bold leading-none tracking-tight">
            FAKEOUT
          </h1>
          <p data-ui="tagline" className="text-sm text-mist">
            Eight seconds. A one-second blind window. First to two.
          </p>

          <div data-ui="identity" className="flex gap-2">
            <label className="min-w-0 flex-1">
              <span className="mb-1 block font-mono text-[10px] uppercase tracking-widest text-mist">Handle</span>
              <input
                data-ui="handle"
                aria-label="Player handle"
                value={game.profile.name}
                maxLength={16}
                onChange={(event) => game.setName(event.target.value)}
                className="w-full min-w-0 rounded-md border border-line bg-obsidian px-3 py-2 font-display font-semibold outline-none"
              />
            </label>
            <label className="w-[108px] shrink-0">
              <span className="mb-1 block font-mono text-[10px] uppercase tracking-widest text-mist">Flag</span>
              <select
                data-ui="flag"
                aria-label="Country flag"
                value={game.profile.flag}
                onChange={(event) => game.setFlag(event.target.value)}
                className="w-full rounded-md border border-line bg-obsidian px-2 py-2"
              >
                {flagChoices.map((country) => (
                  <option key={country.code} value={country.code}>
                    {flagEmoji(country.code)} {country.code}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {game.view === 'queue' ? (
            <div data-ui="searching" className="flex flex-col gap-2 rounded-lg border border-line bg-obsidian p-3">
              <p className="font-display text-lg font-semibold">Searching for a rival…</p>
              <p className="text-sm text-mist">If nobody bites, a bluff walks in.</p>
              <button data-ui="cancel" type="button" onClick={game.cancel} className="rounded-md border border-line px-3 py-2 font-mono text-xs uppercase tracking-widest">
                Cancel
              </button>
            </div>
          ) : game.view === 'room' && game.roomCode ? (
            <div data-ui="room" className="flex flex-col gap-2 rounded-lg border border-line bg-obsidian p-3">
              <p className="font-mono text-[11px] uppercase tracking-widest text-steal">Private room {game.roomCode}</p>
              <input data-ui="room-link" readOnly value={roomLink} aria-label="Invite link" onFocus={(event) => event.currentTarget.select()} className="w-full min-w-0 rounded-md border border-line bg-obsidian px-2 py-2 font-mono text-xs" />
              <div className="grid grid-cols-2 gap-2">
                <button data-ui="copy-room" type="button" onClick={game.copyRoom} className="rounded-md bg-paper px-3 py-2 font-display font-bold text-obsidian">
                  {game.copied ? 'Copied' : 'Copy link'}
                </button>
                <button data-ui="cancel" type="button" onClick={game.cancel} className="rounded-md border border-line px-3 py-2 font-mono text-xs uppercase tracking-widest">
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div data-ui="ctas" className="grid gap-2 sm:grid-cols-2">
              <button data-ui="play" type="button" onClick={game.play} className="rounded-lg bg-strike px-4 py-3 font-display text-lg font-bold tracking-wide text-white">
                PLAY 1v1
              </button>
              <button data-ui="friend" type="button" onClick={game.friend} className="rounded-lg border border-steal bg-obsidian px-4 py-3 font-display text-lg font-bold tracking-wide text-steal">
                PLAY WITH A FRIEND
              </button>
            </div>
          )}

          {game.error && <p data-ui="error" className="font-mono text-xs text-strike">{game.error}</p>}

          <ul data-ui="legend" className="grid gap-2 sm:grid-cols-3">
            {CARD_ORDER.map((card) => (
              <li key={card} data-ui={`legend-${card}`} className={`rounded-md border border-line px-2 py-2 text-xs ${CARD_META[card].text}`}>
                <span className="mr-1" aria-hidden>{CARD_META[card].emoji}</span>
                <span className="font-display font-bold tracking-wide">{CARD_META[card].label}</span>
                <span className="mt-0.5 block text-[11px] text-mist">beats {CARD_META[card].beats}</span>
              </li>
            ))}
          </ul>
          <p data-ui="you-streak" className="font-mono text-xs text-mist">
            Your streak <span className="text-steal">🔥{game.profile.streak}</span>
            <span className="mx-2 text-line">·</span>
            best 🔥{game.profile.best}
            <span className="mx-2 text-line">·</span>
            slain 🔥{game.profile.slain}
          </p>
        </section>

        {rail && (
          <aside data-ui="sponsor-rail" className="hidden xl:block">
            <SponsorLink
              spot={rail}
              layout="rail"
              className="flex flex-col gap-2 rounded-xl border border-line bg-ink p-4"
            />
            <p className="mt-2 text-xs leading-relaxed text-mist">
              Open spot. Same link the ribbon uses until a sponsor claims it. It never sits on top of a live duel.
            </p>
          </aside>
        )}
      </div>

      <section data-ui="leaderboard" className="rounded-xl border border-line bg-ink">
        <details open className="p-3">
          <summary data-ui="board-summary" className="cursor-pointer font-display font-semibold">
            Leaderboard
          </summary>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <Board title="Active streaks" rows={board.active} empty="No live streaks yet." testId="board-active" />
            <Board title="Best today" rows={board.daily} empty="Nobody has heated up today." testId="board-daily" />
          </div>
        </details>
      </section>

      {rail && (
        <div data-ui="sponsor-strip" className="xl:hidden">
          <SponsorLink spot={rail} layout="strip" className="flex min-w-0 items-center gap-3 rounded-md border border-line bg-ink px-3 py-2" />
        </div>
      )}

      <p className="text-[11px] text-mist">Flag guess uses your locale, then the edge country header when one is present. {countryName(game.profile.flag)} selected.</p>
      <Footer />
    </div>
  );
}

function Board({ title, rows, empty, testId }: { title: string; rows: BoardRow[]; empty: string; testId: string }) {
  return (
    <div data-ui={testId} className="min-w-0">
      <h2 className="mb-2 font-mono text-[10px] uppercase tracking-widest text-mist">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-mist">{empty}</p>
      ) : (
        <ol className="flex flex-col gap-1.5">
          {rows.map((row, index) => (
            <li key={`${row.handle}-${index}`} className="flex min-w-0 items-center gap-2 text-sm">
              <span className="w-5 shrink-0 font-mono text-xs text-mist">{index + 1}</span>
              <span className="shrink-0" aria-hidden>{flagEmoji(row.flag)}</span>
              <span className="min-w-0 flex-1 truncate font-display font-semibold">{row.handle}</span>
              <span className="ml-auto shrink-0 font-mono text-xs text-steal">🔥{row.streak}</span>
              <span className="shrink-0 font-mono text-[10px] text-mist">slain {row.slain}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
