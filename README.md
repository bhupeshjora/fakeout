# FAKEOUT

Live 1v1 bluffing duel. Telegraph a card, switch in the one-second blind window, lock in, and shatter their streak.

Strike beats Steal. Steal beats Shield. Shield beats Strike. A mirror is a clash: no point, then a 4-second sudden-death round. First to two points wins.

## Local

```bash
npm install
npm run dev
```

Vite serves the client at `http://127.0.0.1:5173` and proxies `/api` and `/ws` to the game server on port `3001`.

```bash
npm run typecheck
npm run build
npm start
```

`npm start` serves the built client, HTTP API, and WebSocket from one process on `0.0.0.0:$PORT` (default `3000`).

After a build, `npx tsx scripts/e2e.ts` plays scripted duels against that server. Install Playwright's Chromium (`npx playwright install chromium`) if you also want the layout pass at 1280×680, 390×844, and 390×560.

Copy `.env.example` to `.env` if you want a custom port or an admin key.

## Docker

```bash
docker build -t fakeout .
docker run --rm -p 3000:3000 -e PORT=3000 fakeout
```

The image binds `0.0.0.0:$PORT`. Stats and the leaderboard live in process memory. `POST /api/admin/stats/restore` with `Authorization: Bearer $ADMIN_KEY` can put counters back after a restart. Sponsor copy can be replaced with `SPONSORS_JSON` without a code change.

## Play

- **PLAY 1v1** queues a public duel. If nobody else is waiting within 2.5s, you get a bluffing bot.
- **PLAY WITH A FRIEND** opens a private `?room=CODE` link.
- Keys in a duel: `1` Strike, `2` Steal, `3` Shield, Space or Enter to lock in.
- Emotes: the four buttons under the lock (also `q` `w` `e` `r`).

Hover updates are throttled to about 20 per second. In the last second, selections hide. If both players lock early, the clock snaps to half a second.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/stats` | Online, peak, duels, rounds, fakeouts, streaks, visits |
| GET | `/api/leaderboard` | Active streaks and best streaks today |
| GET | `/api/sponsors` | The four sponsor spots |
| GET | `/api/geo` | Flag guess from `CF-IPCountry` or `Accept-Language` |
| POST | `/api/admin/stats/restore` | Restore counters when `ADMIN_KEY` is set |

Pages: `/`, `/stats`, `/about`, `/privacy`, `/terms`.
