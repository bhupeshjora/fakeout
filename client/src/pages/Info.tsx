import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Footer, TopBar } from '../components/Chrome';
import { flagEmoji } from '../lib/flags';

export function About() {
  useEffect(() => { document.title = 'About — FAKEOUT'; }, []);
  return (
    <Article page="about" kicker="About" title="A live bluff, not a ladder grind.">
      <p>
        Fakeout is a competitive 1v1 card duel you can open and play immediately. There is no account.
        You pick a handle and a flag, queue into a public match, or send a friend a room link.
      </p>
      <p>
        Each round lasts eight seconds. While the clock is open, both players see the card the other is
        hovering, so you can bait, mirror, and switch. The last second goes dark: selections hide, and a
        late snap-switch is the whole point. Lock in early if you want the read frozen. First to two points
        takes the duel. A mirror match is a clash — nobody scores, and a four-second sudden-death round starts.
      </p>
      <h2>The triangle</h2>
      <ul>
        <li>Strike beats Steal.</li>
        <li>Steal beats Shield.</li>
        <li>Shield beats Strike.</li>
      </ul>
      <p>
        Win streaks ride with your browser and with the server session that knows your token. Beat someone
        who is on a streak of three or more and the arena calls it a shatter. The result card is yours to
        download, copy, or post.
      </p>
      <p>
        Fakeout is an independent browser game. Questions and sponsor notes go through the open sponsor form
        linked on the lobby, or the project repository at github.com/bhupeshjora/fakeout.
      </p>
    </Article>
  );
}

export function Privacy() {
  useEffect(() => { document.title = 'Privacy — FAKEOUT'; }, []);
  return (
    <Article page="privacy" kicker="Privacy" title="What this game remembers.">
      <p>
        Fakeout does not ask you to create an account, and it does not sell personal information. Playing
        the game is the whole product.
      </p>
      <h2>On your device</h2>
      <p>
        Your handle, flag, mute preference, streak, and a random session token are stored in localStorage
        under your origin. That is how a returning visit keeps the same name and streak. You can clear it
        in your browser any time; the next visit starts fresh.
      </p>
      <h2>On the server</h2>
      <p>
        The game server keeps an in-memory session for the token you send over the WebSocket: handle, flag,
        current streak, and match state. It also keeps aggregate counters (duels played, rounds, fakeouts,
        visitors, daily unique tokens) and a short leaderboard. Those values live in process memory. A
        restart clears them unless an operator restores a stats snapshot through the admin endpoint.
      </p>
      <p>
        The country flag can be guessed from your browser language and, when a proxy adds it, from a
        CF-IPCountry header. That code is used to pre-select a flag. It is not stored as a location history.
        The server does not keep a log of your IP address for the game.
      </p>
      <h2>Sponsors and links</h2>
      <p>
        Sponsor spots are ordinary links. Following one takes you to another site, which has its own policy.
        Fakeout does not run a third-party ad auction and does not drop advertising cookies.
      </p>
      <h2>Children</h2>
      <p>
        Fakeout is a general-audience game. It is not directed at children under 13, and it does not
        knowingly collect personal information from them.
      </p>
      <p>
        Questions about this policy can be sent via the project repository at github.com/bhupeshjora/fakeout.
      </p>
    </Article>
  );
}

export function Terms() {
  useEffect(() => { document.title = 'Terms — FAKEOUT'; }, []);
  return (
    <Article page="terms" kicker="Terms" title="Play fair. Don't wager.">
      <p>
        By opening Fakeout and playing a duel you agree to these terms. If you do not agree, close the tab.
      </p>
      <h2>The game</h2>
      <p>
        Fakeout is a free, skill-and-bluff browser game. Nothing in it is a wager, a prize draw, or a cash
        competition. Streaks, leaderboards, and result cards are bragging rights only. They have no cash value.
      </p>
      <h2>Acceptable use</h2>
      <p>
        Don't attack the service, flood the socket, impersonate another player in a way that harasses them,
        or use the game to distribute malware or scams. We may drop connections that threaten the arena.
      </p>
      <h2>No warranty</h2>
      <p>
        The game is provided as-is. Matches can end early if a connection drops. Stats in memory can reset
        when the process restarts. We don't promise a particular uptime, ranking, or result.
      </p>
      <h2>Your handle</h2>
      <p>
        You pick the name that appears in duels and on the leaderboard. Don't use a name that infringes
        someone else's rights or that is just there to abuse another player.
      </p>
      <p>
        These terms can be updated by shipping a new version of this page. Continuing to play after an
        update means you accept the current page. See also the <Link to="/privacy" className="text-shield">privacy page</Link>.
      </p>
    </Article>
  );
}

interface StatsBody {
  online: number;
  peakOnline: number;
  activeMatches: number;
  totalDuels: number;
  totalRounds: number;
  totalFakeouts: number;
  biggestStreak: number;
  dau: number;
  visits: number;
  startedAt: string;
}

export function StatsPage() {
  const [stats, setStats] = useState<StatsBody | null>(null);
  const [board, setBoard] = useState<{ handle: string; flag: string; streak: number; slain: number }[]>([]);
  useEffect(() => { document.title = 'Stats — FAKEOUT'; }, []);
  useEffect(() => {
    let dead = false;
    Promise.all([fetch('/api/stats').then((r) => r.json()), fetch('/api/leaderboard').then((r) => r.json())])
      .then(([body, leaders]: [StatsBody, { active?: { handle: string; flag: string; streak: number; slain: number }[] }]) => {
        if (dead) return;
        setStats(body);
        setBoard(leaders.active ?? []);
      })
      .catch(() => undefined);
    return () => { dead = true; };
  }, []);

  const cells: { label: string; value: string }[] = stats
    ? [
      { label: 'Online', value: String(stats.online) },
      { label: 'Peak online', value: String(stats.peakOnline) },
      { label: 'Live duels', value: String(stats.activeMatches) },
      { label: 'Duels', value: String(stats.totalDuels) },
      { label: 'Rounds', value: String(stats.totalRounds) },
      { label: 'Fakeouts', value: String(stats.totalFakeouts) },
      { label: 'Biggest streak', value: String(stats.biggestStreak) },
      { label: 'Players today', value: String(stats.dau) },
      { label: 'Visits', value: String(stats.visits) },
    ]
    : [];

  return (
    <Article page="stats" kicker="Stats" title="The arena, in numbers.">
      <p>Live counters from this process. They reset when the server restarts unless an operator restores them.</p>
      <div data-ui="stat-grid" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {cells.map((cell) => (
          <div key={cell.label} data-ui={`stat-${cell.label.replace(/\s+/g, '-').toLowerCase()}`} className="rounded-lg border border-line bg-ink p-3">
            <div className="font-mono text-2xl font-semibold text-paper">{cell.value}</div>
            <div className="mt-1 text-xs text-mist">{cell.label}</div>
          </div>
        ))}
      </div>
      {stats && <p className="font-mono text-xs text-mist">Up since {new Date(stats.startedAt).toLocaleString()}</p>}
      <h2>Active streaks</h2>
      {board.length === 0 ? <p>No live streaks.</p> : (
        <ul className="flex flex-col gap-1">
          {board.map((row) => (
            <li key={row.handle} className="flex gap-2 text-sm">
              <span aria-hidden>{flagEmoji(row.flag)}</span>
              <span className="truncate">{row.handle}</span>
              <span className="ml-auto font-mono text-steal">🔥{row.streak}</span>
            </li>
          ))}
        </ul>
      )}
    </Article>
  );
}

function Article({ page, kicker, title, children }: { page: string; kicker: string; title: string; children: ReactNode }) {
  return (
    <div data-page={page} className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col gap-3 px-3 py-3">
      <TopBar />
      <article data-ui="article" className="flex flex-col gap-3 text-sm leading-relaxed text-mist">
        <p data-ui="page-kicker" className="font-mono text-[11px] uppercase tracking-widest text-shield">{kicker}</p>
        <h1 data-ui="page-title" className="font-display text-4xl font-bold leading-none text-paper">{title}</h1>
        {children}
      </article>
      <Footer />
    </div>
  );
}
