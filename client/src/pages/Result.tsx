import { useEffect, useRef, useState } from 'react';
import { Footer, SponsorLink, TopBar } from '../components/Chrome';
import { flagEmoji } from '../lib/flags';
import { drawShareCard } from '../lib/shareCard';
import { CARD_META } from '../lib/types';
import { useGame } from '../state';

export function Result() {
  const game = useGame();
  const result = game.result;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [note, setNote] = useState('');
  const [shake, setShake] = useState(false);

  useEffect(() => {
    if (!result || !canvasRef.current) return;
    drawShareCard(canvasRef.current, result);
    if (result.win && result.shattered >= 3) {
      setShake(true);
      const id = window.setTimeout(() => setShake(false), 480);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [result]);

  if (!result) return null;
  const sponsor = game.sponsors.find((spot) => spot.id === 'result');
  const headline = result.win && result.shattered >= 3
    ? `STREAK SHATTERED 💥`
    : result.win
      ? `🔥 ${result.streak}`
      : 'Run it back';

  async function copyImage() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob || !navigator.clipboard?.write) {
      setNote('Download the PNG instead');
      return;
    }
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setNote('Image copied');
    } catch {
      setNote('Download the PNG instead');
    }
  }

  function download() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `fakeout-${result!.ys}-${result!.os}.png`;
    link.click();
  }

  function share() {
    const text = result!.win && result!.shattered >= 3
      ? `SHATTERED a 🔥 ${result!.shattered} streak on FAKEOUT. ${result!.ys}-${result!.os}. The blind window sends its regards.`
      : result!.win
        ? `🔥 ${result!.streak} streak on FAKEOUT. ${result!.ys}-${result!.os} in a live bluff duel.`
        : `Got read on FAKEOUT ${result!.ys}-${result!.os}. Run it back.`;
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  }

  return (
    <div
      data-page="result"
      data-win={result.win ? '1' : '0'}
      data-forfeit={result.forfeit ? '1' : '0'}
      data-ys={result.ys}
      data-os={result.os}
      data-result-streak={result.streak}
      className={`mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-3 px-3 py-3 ${shake ? 'shake' : ''}`}
    >
      <TopBar />
      <section data-ui="result-head" className="flex flex-col gap-1">
        <p data-ui="result-kicker" className="font-mono text-[11px] uppercase tracking-widest text-mist">
          {result.forfeit ? 'Rival dipped' : 'Duel over'}
        </p>
        <h1 data-ui="result-title" className="font-display text-4xl font-bold leading-none">
          {headline}
        </h1>
        <p data-ui="result-score" className="font-mono text-sm text-mist">
          {flagEmoji(result.you.flag)} {result.you.name} {result.ys} – {result.os} {flagEmoji(result.opp.flag)} {result.opp.name}
          {result.win && result.shattered >= 3 ? ` · SHATTERED A 🔥 ${result.shattered} STREAK` : ''}
          {` · fakeouts ${result.fakeouts}`}
        </p>
      </section>

      <canvas ref={canvasRef} width={1200} height={675} data-ui="share-card" className="h-auto w-full rounded-xl border border-line" />

      <div data-ui="rounds" className="flex flex-wrap gap-2">
        {result.rounds.map((round, index) => (
          <span key={`${round.you}-${index}`} className="rounded-md border border-line bg-ink px-2 py-1 font-mono text-[11px] text-mist">
            {CARD_META[round.you].emoji} {round.result === 'clash' ? 'CLASH' : round.result.toUpperCase()}
          </span>
        ))}
      </div>

      <div data-ui="result-actions" className="grid grid-cols-2 gap-2">
        <button data-ui="download" type="button" onClick={download} className="rounded-lg bg-paper px-3 py-3 font-display font-bold text-obsidian">
          Download PNG
        </button>
        <button data-ui="copy-image" type="button" onClick={() => void copyImage()} className="rounded-lg border border-line px-3 py-3 font-display font-bold">
          Copy Image
        </button>
        <button data-ui="share-x" type="button" onClick={share} className="rounded-lg border border-line px-3 py-3 font-display font-bold">
          Share on X
        </button>
        {!result.forfeit ? (
          <button data-ui="rematch" type="button" onClick={game.rematch} className="rounded-lg bg-strike px-3 py-3 font-display font-bold text-white">
            {result.rematchWait ? 'Waiting…' : result.rematchAsk ? 'Accept rematch' : 'Rematch'}
          </button>
        ) : (
          <span data-ui="rematch-gone" className="flex items-center justify-center rounded-lg border border-line px-3 py-3 text-sm text-mist">
            No rematch
          </span>
        )}
        <button data-ui="next" type="button" onClick={game.next} className="col-span-2 rounded-lg border border-shield px-3 py-3 font-display font-bold text-shield">
          Next Duel
        </button>
      </div>
      {note && <p data-ui="copy-note" className="text-center font-mono text-xs text-mist">{note}</p>}
      {result.rematchAsk && <p data-ui="rematch-ask" className="text-center text-sm text-steal">They want a runback.</p>}

      {sponsor && (
        <SponsorLink
          spot={sponsor}
          layout="result"
          className="flex min-w-0 items-center justify-center gap-2 self-center rounded-full border border-line px-3 py-1.5"
        />
      )}
      <Footer />
    </div>
  );
}
