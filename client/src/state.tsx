import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router-dom';
import { sfx } from './lib/audio';
import { flagFromLocale } from './lib/flags';
import { cleanHandle, randomHandle } from './lib/names';
import {
  DEFAULT_SPONSORS,
  type Card,
  type DuelState,
  type Profile,
  type PublicPlayer,
  type ResultState,
  type RoundView,
  type SponsorSpot,
} from './lib/types';

const KEY = 'fakeout.profile.v1';

type View = 'lobby' | 'queue' | 'room' | 'duel' | 'result';

interface GameValue {
  profile: Profile;
  setName: (name: string) => void;
  setFlag: (flag: string) => void;
  view: View;
  online: number;
  connected: boolean;
  error: string | null;
  roomCode: string | null;
  copied: boolean;
  tickers: string[];
  tickerIndex: number;
  sponsors: SponsorSpot[];
  duel: DuelState | null;
  result: ResultState | null;
  play: () => void;
  friend: () => void;
  join: (code: string) => void;
  cancel: () => void;
  copyRoom: () => void;
  hover: (card: Card) => void;
  lock: () => void;
  emote: (index: number) => void;
  rematch: () => void;
  next: () => void;
  toggleMute: () => void;
}

const GameContext = createContext<GameValue | null>(null);

export function useGame(): GameValue {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame outside provider');
  return ctx;
}

function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Profile>;
      if (parsed && typeof parsed.tok === 'string' && typeof parsed.name === 'string') {
        return {
          tok: parsed.tok,
          name: cleanHandle(parsed.name) || randomHandle(),
          flag: typeof parsed.flag === 'string' ? parsed.flag : flagFromLocale(),
          flagPicked: true,
          streak: num(parsed.streak),
          best: num(parsed.best),
          slain: num(parsed.slain),
          muted: Boolean(parsed.muted),
        };
      }
    }
  } catch {
    /* fresh profile */
  }
  return {
    tok: crypto.randomUUID(),
    name: randomHandle(),
    flag: flagFromLocale(),
    flagPicked: false,
    streak: 0,
    best: 0,
    slain: 0,
    muted: false,
  };
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function isPlayer(value: unknown): value is PublicPlayer {
  if (!value || typeof value !== 'object') return false;
  const v = value as PublicPlayer;
  return typeof v.name === 'string' && typeof v.flag === 'string' && typeof v.streak === 'number';
}

export function GameProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [profile, setProfile] = useState<Profile>(loadProfile);
  const [view, setView] = useState<View>('lobby');
  const [online, setOnline] = useState(1);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [tickers, setTickers] = useState<string[]>([]);
  const [tickerIndex, setTickerIndex] = useState(0);
  const [sponsors, setSponsors] = useState<SponsorSpot[]>(DEFAULT_SPONSORS);
  const [duel, setDuel] = useState<DuelState | null>(null);
  const [result, setResult] = useState<ResultState | null>(null);

  const profileRef = useRef(profile);
  profileRef.current = profile;
  const viewRef = useRef(view);
  viewRef.current = view;
  const wsRef = useRef<WebSocket | null>(null);
  const helloTimer = useRef<number | null>(null);
  const profileRev = useRef(0);
  const helloRev = useRef(0);
  const hoverTimer = useRef<number | null>(null);
  const pendingHover = useRef<Card | null>(null);
  const lastHover = useRef(0);
  const autoJoined = useRef(false);
  const leaving = useRef(false);
  const createdRoom = useRef(false);
  const onServerRef = useRef<(msg: Record<string, unknown>) => void>(() => {});
  const sendHelloRef = useRef<() => void>(() => {});

  const send = useCallback((msg: object) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }, []);

  const sendHello = useCallback(() => {
    const p = profileRef.current;
    helloRev.current = profileRev.current;
    send({ t: 'hello', name: p.name, flag: p.flag, tok: p.tok, streak: p.streak, best: p.best, slain: p.slain });
  }, [send]);
  sendHelloRef.current = sendHello;

  const scheduleHello = useCallback(() => {
    if (helloTimer.current) window.clearTimeout(helloTimer.current);
    helloTimer.current = window.setTimeout(() => {
      helloTimer.current = null;
      sendHello();
    }, 80);
  }, [sendHello]);

  const flushHover = useCallback(() => {
    if (hoverTimer.current) {
      window.clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
    const card = pendingHover.current;
    if (!card) return;
    lastHover.current = performance.now();
    send({ t: 'hover', c: card });
  }, [send]);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(profile));
    sfx.setMuted(profile.muted);
  }, [profile]);

  useEffect(() => {
    let closed = false;
    let retry: number | null = null;
    const open = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const ws = new WebSocket(`${proto}://${window.location.host}/ws`);
      wsRef.current = ws;
      ws.onopen = () => {
        if (closed) return;
        setConnected(true);
        sendHelloRef.current();
      };
      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        setConnected(false);
        if (viewRef.current === 'duel' || viewRef.current === 'queue' || viewRef.current === 'room') {
          setError('Connection dropped');
          setView('lobby');
          setDuel(null);
        }
        if (!closed) retry = window.setTimeout(open, 900);
      };
      ws.onerror = () => undefined;
      ws.onmessage = (event) => {
        if (typeof event.data !== 'string') return;
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(event.data) as Record<string, unknown>;
        } catch {
          return;
        }
        onServerRef.current(msg);
      };
    };
    open();
    return () => {
      closed = true;
      if (retry) window.clearTimeout(retry);
      wsRef.current?.close();
    };
    // Reconnect uses window.location; the socket is created once per mount.
  }, []);

  function adoptServer(msg: Record<string, unknown>) {
    setProfile((prev) => ({
      ...prev,
      tok: typeof msg.tok === 'string' ? msg.tok : prev.tok,
      name: typeof msg.name === 'string' ? msg.name : prev.name,
      flag: typeof msg.flag === 'string' ? msg.flag : prev.flag,
      streak: typeof msg.streak === 'number' ? msg.streak : prev.streak,
      best: typeof msg.best === 'number' ? msg.best : prev.best,
      slain: typeof msg.slain === 'number' ? msg.slain : prev.slain,
    }));
  }

  function onServer(msg: Record<string, unknown>) {
    switch (msg.t) {
      case 'welcome':
        adoptServer(msg);
        setOnline(typeof msg.online === 'number' ? msg.online : 1);
        if (Array.isArray(msg.tickers)) setTickers(msg.tickers.filter((item) => typeof item === 'string'));
        {
          const room = new URLSearchParams(location.search).get('room');
          if (room && !autoJoined.current && !createdRoom.current) {
            autoJoined.current = true;
            send({ t: 'join', code: room });
          }
        }
        break;
      case 'profile':
        if (profileRev.current !== helloRev.current) {
          setProfile((prev) => ({
            ...prev,
            name: typeof msg.name === 'string' ? msg.name : prev.name,
            flag: typeof msg.flag === 'string' ? msg.flag : prev.flag,
          }));
        } else {
          adoptServer(msg);
        }
        break;
      case 'presence':
        if (typeof msg.online === 'number') setOnline(msg.online);
        break;
      case 'tickers':
        if (Array.isArray(msg.items)) setTickers(msg.items.filter((item) => typeof item === 'string'));
        break;
      case 'ticker':
        if (typeof msg.text === 'string') {
          setTickers((prev) => [msg.text as string, ...prev].slice(0, 12));
          setTickerIndex(0);
        }
        break;
      case 'queued':
        leaving.current = false;
        setError(null);
        setView('queue');
        break;
      case 'room':
        if (typeof msg.code === 'string') {
          createdRoom.current = true;
          setRoomCode(msg.code);
          setView('room');
          setError(null);
          const url = new URL(window.location.href);
          url.searchParams.set('room', msg.code);
          window.history.replaceState({}, '', url);
        }
        break;
      case 'round':
        if (!isPlayer(msg.you) || !isPlayer(msg.opp) || typeof msg.ms !== 'number') return;
        leaving.current = false;
        pendingHover.current = null;
        setResult(null);
        setDuel({
          round: typeof msg.n === 'number' ? msg.n : 1,
          ys: typeof msg.ys === 'number' ? msg.ys : 0,
          os: typeof msg.os === 'number' ? msg.os : 0,
          endsAt: performance.now() + msg.ms,
          clash: Boolean(msg.clash),
          blind: false,
          you: msg.you,
          opp: msg.opp,
          yourCard: null,
          oppCard: null,
          youLocked: false,
          oppLocked: false,
          switched: false,
          reveal: null,
          emoteYou: null,
          emoteOpp: null,
          rematchWait: false,
          rematchAsk: false,
        });
        setView('duel');
        sfx.unlock();
        break;
      case 'opp':
        setDuel((prev) => {
          if (!prev || prev.blind || prev.oppLocked) return prev;
          const card = msg.c;
          if (card !== 'strike' && card !== 'steal' && card !== 'shield') return prev;
          return { ...prev, oppCard: card, switched: Boolean(msg.sw) };
        });
        if (msg.sw) sfx.click();
        break;
      case 'blind':
        setDuel((prev) => (prev ? { ...prev, blind: true, oppCard: null, switched: false } : prev));
        break;
      case 'lock':
        setDuel((prev) => {
          if (!prev) return prev;
          if (msg.who === 'you') return { ...prev, youLocked: true };
          if (msg.who === 'opp') return { ...prev, oppLocked: true, oppCard: null };
          return prev;
        });
        sfx.lock();
        break;
      case 'snap': {
        const ms = msg.ms;
        if (typeof ms === 'number') {
          setDuel((prev) => (prev ? { ...prev, endsAt: performance.now() + ms, blind: ms <= 1000 ? true : prev.blind } : prev));
        }
        break;
      }
      case 'emote': {
        const emoji = msg.e;
        if (typeof emoji !== 'number') return;
        setDuel((prev) => {
          if (!prev) return prev;
          if (msg.who === 'you') return { ...prev, emoteYou: emoji };
          return { ...prev, emoteOpp: emoji };
        });
        window.setTimeout(() => {
          setDuel((prev) => {
            if (!prev) return prev;
            if (msg.who === 'you') return { ...prev, emoteYou: null };
            return { ...prev, emoteOpp: null };
          });
        }, 1600);
        break;
      }
      case 'reveal': {
        const you = asCard(msg.you);
        const opp = asCard(msg.opp);
        const resultKind = asResult(msg.result);
        if (!you || !opp || !resultKind) return;
        setDuel((prev) => {
          if (!prev) return prev;
          const next = {
            ...prev,
            blind: false,
            yourCard: you,
            oppCard: opp,
            ys: typeof msg.ys === 'number' ? msg.ys : prev.ys,
            os: typeof msg.os === 'number' ? msg.os : prev.os,
            reveal: {
              you,
              opp,
              result: resultKind,
              fake: Boolean(msg.fake),
              ys: typeof msg.ys === 'number' ? msg.ys : prev.ys,
              os: typeof msg.os === 'number' ? msg.os : prev.os,
            },
          };
          return next;
        });
        if (resultKind === 'clash') sfx.clash();
        else if (resultKind === 'win' && msg.fake) sfx.shatter();
        else if (resultKind === 'win') sfx.win();
        else sfx.lose();
        break;
      }
      case 'end':
        if (leaving.current) {
          leaving.current = false;
          return;
        }
        if (!isPlayer(msg.you) || !isPlayer(msg.opp) || !Array.isArray(msg.rounds)) return;
        profileRev.current += 1;
        setProfile((prev) => ({
          ...prev,
          streak: typeof msg.streak === 'number' ? msg.streak : prev.streak,
          best: typeof msg.best === 'number' ? msg.best : prev.best,
          slain: typeof msg.slain === 'number' ? msg.slain : prev.slain,
        }));
        setResult({
          win: Boolean(msg.win),
          forfeit: Boolean(msg.forfeit),
          ys: num(msg.ys),
          os: num(msg.os),
          streak: num(msg.streak),
          best: num(msg.best),
          slain: num(msg.slain),
          oppStreak: num(msg.oppStreak),
          shattered: num(msg.shattered),
          rounds: msg.rounds.filter(isRound),
          fakeouts: num(msg.fakeouts),
          oppFake: num(msg.oppFake),
          you: msg.you,
          opp: msg.opp,
          rematchWait: false,
          rematchAsk: false,
        });
        setView('result');
        if (msg.win && num(msg.shattered) >= 3) sfx.shatter();
        break;
      case 'rematchWait':
        setResult((prev) => (prev ? { ...prev, rematchWait: true } : prev));
        break;
      case 'rematchAsk':
        setResult((prev) => (prev ? { ...prev, rematchAsk: true } : prev));
        break;
      case 'lobby':
        setView('lobby');
        setDuel(null);
        break;
      case 'err':
        setError(typeof msg.m === 'string' ? msg.m : 'Something broke');
        if (viewRef.current === 'queue') setView('lobby');
        break;
      default:
        break;
    }
  }
  onServerRef.current = onServer;

  useEffect(() => {
    if (tickers.length < 2) return;
    const id = window.setInterval(() => setTickerIndex((n) => (n + 1) % tickers.length), 3500);
    return () => window.clearInterval(id);
  }, [tickers.length]);

  useEffect(() => {
    let dead = false;
    fetch('/api/sponsors')
      .then((res) => res.json())
      .then((body: { spots?: SponsorSpot[] }) => {
        if (!dead && Array.isArray(body.spots) && body.spots.length) setSponsors(body.spots);
      })
      .catch(() => undefined);
    if (!profileRef.current.flagPicked) {
      fetch('/api/geo')
        .then((res) => res.json())
        .then((body: { country?: string | null }) => {
          if (dead || profileRef.current.flagPicked || !body.country || !/^[A-Z]{2}$/.test(body.country)) return;
          setProfile((prev) => (prev.flagPicked ? prev : { ...prev, flag: body.country as string }));
          scheduleHello();
        })
        .catch(() => undefined);
    }
    return () => {
      dead = true;
    };
  }, [scheduleHello]);

  useEffect(() => {
    if (location.pathname !== '/' && (view === 'duel' || view === 'queue' || view === 'room')) {
      leaving.current = true;
      send({ t: 'leave' });
      setView('lobby');
      setDuel(null);
    }
  }, [location.pathname, send, view]);

  const setName = useCallback((name: string) => {
    setProfile((prev) => ({ ...prev, name: cleanHandle(name) }));
    scheduleHello();
  }, [scheduleHello]);

  const setFlag = useCallback((flag: string) => {
    setProfile((prev) => ({ ...prev, flag, flagPicked: true }));
    scheduleHello();
  }, [scheduleHello]);

  const play = useCallback(() => {
    sfx.unlock();
    setError(null);
    if (helloTimer.current) {
      window.clearTimeout(helloTimer.current);
      helloTimer.current = null;
    }
    sendHello();
    send({ t: 'queue' });
  }, [send, sendHello]);

  const friend = useCallback(() => {
    sfx.unlock();
    setError(null);
    sendHello();
    send({ t: 'create' });
  }, [send, sendHello]);

  const join = useCallback((code: string) => {
    sfx.unlock();
    setError(null);
    sendHello();
    send({ t: 'join', code });
  }, [send, sendHello]);

  const cancel = useCallback(() => {
    send({ t: 'cancel' });
    setView('lobby');
    setRoomCode(null);
  }, [send]);

  const copyRoom = useCallback(() => {
    if (!roomCode) return;
    const url = `${window.location.origin}/?room=${roomCode}`;
    const done = () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(done).catch(() => done());
    } else done();
  }, [roomCode]);

  const hover = useCallback((card: Card) => {
    setDuel((prev) => {
      if (!prev || prev.youLocked || prev.reveal) return prev;
      return { ...prev, yourCard: card };
    });
    pendingHover.current = card;
    sfx.click();
    const wait = 50 - (performance.now() - lastHover.current);
    if (wait <= 0) flushHover();
    else if (hoverTimer.current == null) hoverTimer.current = window.setTimeout(flushHover, wait);
  }, [flushHover]);

  const lock = useCallback(() => {
    flushHover();
    send({ t: 'lock' });
  }, [flushHover, send]);

  const emote = useCallback((index: number) => {
    send({ t: 'emote', e: index });
  }, [send]);

  const rematch = useCallback(() => {
    sfx.unlock();
    send({ t: 'rematch' });
  }, [send]);

  const next = useCallback(() => {
    leaving.current = true;
    send({ t: 'leave' });
    setResult(null);
    setDuel(null);
    setView('lobby');
  }, [send]);

  const toggleMute = useCallback(() => {
    setProfile((prev) => {
      const muted = !prev.muted;
      sfx.setMuted(muted);
      if (!muted) sfx.unlock();
      return { ...prev, muted };
    });
  }, []);

  const value = useMemo<GameValue>(() => ({
    profile, setName, setFlag, view, online, connected, error, roomCode, copied,
    tickers, tickerIndex, sponsors, duel, result, play, friend, join, cancel,
    copyRoom, hover, lock, emote, rematch, next, toggleMute,
  }), [
    profile, setName, setFlag, view, online, connected, error, roomCode, copied,
    tickers, tickerIndex, sponsors, duel, result, play, friend, join, cancel,
    copyRoom, hover, lock, emote, rematch, next, toggleMute,
  ]);

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

function asResult(value: unknown): 'win' | 'lose' | 'clash' | null {
  return value === 'win' || value === 'lose' || value === 'clash' ? value : null;
}

function asCard(value: unknown): Card | null {
  return value === 'strike' || value === 'steal' || value === 'shield' ? value : null;
}

function isRound(value: unknown): value is RoundView {
  if (!value || typeof value !== 'object') return false;
  const v = value as RoundView;
  const card = (c: string) => c === 'strike' || c === 'steal' || c === 'shield';
  return card(v.you) && card(v.opp) && (v.result === 'win' || v.result === 'lose' || v.result === 'clash');
}
