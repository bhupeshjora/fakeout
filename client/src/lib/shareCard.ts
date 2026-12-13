import { flagEmoji } from './flags';
import type { Card, ResultState } from './types';

const COLORS: Record<Card, string> = {
  strike: '#FF2D3A',
  steal: '#F5B325',
  shield: '#2DE2F0',
};

export function drawShareCard(canvas: HTMLCanvasElement, result: ResultState): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const width = 1200;
  const height = 675;
  canvas.width = width;
  canvas.height = height;

  ctx.fillStyle = '#0A0A0F';
  ctx.fillRect(0, 0, width, height);

  const bar = ctx.createLinearGradient(0, 0, width, 0);
  bar.addColorStop(0, '#FF2D3A');
  bar.addColorStop(0.5, '#F5B325');
  bar.addColorStop(1, '#2DE2F0');
  ctx.fillStyle = bar;
  ctx.fillRect(0, 0, width, 12);

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#F4F4F6';
  ctx.font = '700 34px "Space Grotesk", sans-serif';
  ctx.fillText('FAKEOUT', 56, 78);
  ctx.fillStyle = '#9A9AA8';
  ctx.font = '500 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('LIVE 1V1 BLUFFING DUEL', 230, 74);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#F4F4F6';
  ctx.font = '600 28px "Space Grotesk", sans-serif';
  ctx.fillText(playerLine(result.you.flag, result.you.name), 56, 150);
  ctx.textAlign = 'right';
  ctx.fillText(playerLine(result.opp.flag, result.opp.name), width - 56, 150);

  ctx.textAlign = 'center';
  ctx.fillStyle = result.win ? '#F4F4F6' : '#9A9AA8';
  ctx.font = '700 132px "Space Grotesk", sans-serif';
  ctx.fillText(`${result.ys}  –  ${result.os}`, width / 2, 310);
  ctx.font = '600 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#9A9AA8';
  ctx.fillText(result.win ? 'YOU TAKE THE DUEL' : 'READ LIKE A BOOK', width / 2, 348);

  const rounds = result.rounds.length ? result.rounds : [];
  drawRounds(ctx, rounds, width);

  ctx.textAlign = 'left';
  if (result.win && result.shattered > 0) {
    ctx.fillStyle = '#FF2D3A';
    ctx.font = '700 36px "Space Grotesk", sans-serif';
    ctx.fillText(`SHATTERED A 🔥 ${result.shattered} STREAK`, 56, 590);
    ctx.fillStyle = '#F5B325';
    ctx.font = '600 22px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(`NOW ON 🔥 ${result.streak}`, 56, 626);
  } else if (result.win) {
    ctx.fillStyle = '#F5B325';
    ctx.font = '700 40px "Space Grotesk", sans-serif';
    ctx.fillText(`🔥 ${result.streak} STREAK`, 56, 604);
  } else {
    ctx.fillStyle = '#9A9AA8';
    ctx.font = '700 36px "Space Grotesk", sans-serif';
    ctx.fillText(result.streak > 0 ? `🔥 ${result.streak} STREAK` : 'STREAK RESET', 56, 604);
  }

  ctx.textAlign = 'right';
  ctx.fillStyle = '#2DE2F0';
  ctx.font = '700 28px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(`FAKEOUTS ${result.fakeouts}`, width - 56, 600);
  ctx.fillStyle = '#9A9AA8';
  ctx.font = '500 16px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('BEST OF 3', width - 56, 630);
}

function playerLine(flag: string, name: string): string {
  const emoji = flagEmoji(flag);
  return `${emoji} ${flag}  ${name}`.slice(0, 42);
}

function drawRounds(ctx: CanvasRenderingContext2D, rounds: ResultState['rounds'], width: number): void {
  if (!rounds.length) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#9A9AA8';
    ctx.font = '500 18px "Space Grotesk", sans-serif';
    ctx.fillText('NO ROUNDS RECORDED', width / 2, 460);
    return;
  }
  const gap = 16;
  const size = Math.min(84, Math.floor((width - 112 - gap * (rounds.length - 1)) / rounds.length));
  const total = rounds.length * size + (rounds.length - 1) * gap;
  let x = (width - total) / 2;
  const y = 400;
  for (const round of rounds) {
    drawGlyph(ctx, round.you, x, y, size, round.result === 'win');
    ctx.fillStyle = round.result === 'clash' ? '#9A9AA8' : round.result === 'win' ? '#F4F4F6' : '#FF2D3A';
    ctx.font = '700 12px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    const tag = round.result === 'clash' ? 'CLASH' : round.result === 'win' ? 'WIN' : 'LOSS';
    ctx.fillText(tag, x + size / 2, y + size + 22);
    x += size + gap;
  }
}

function drawGlyph(ctx: CanvasRenderingContext2D, card: Card, x: number, y: number, size: number, hot: boolean): void {
  const color = COLORS[card];
  ctx.fillStyle = '#14141C';
  roundRect(ctx, x, y, size, size, 14);
  ctx.fill();
  ctx.strokeStyle = hot ? color : '#2A2A36';
  ctx.lineWidth = 3;
  roundRect(ctx, x + 1.5, y + 1.5, size - 3, size - 3, 12);
  ctx.stroke();
  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  if (card === 'strike') {
    ctx.beginPath();
    ctx.moveTo(-16, 16);
    ctx.lineTo(16, -16);
    ctx.moveTo(-16, -8);
    ctx.lineTo(-6, -16);
    ctx.lineTo(-4, -6);
    ctx.moveTo(6, 4);
    ctx.lineTo(16, 8);
    ctx.lineTo(8, 16);
    ctx.stroke();
  } else if (card === 'steal') {
    ctx.beginPath();
    ctx.arc(0, 2, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-5, 0, 2.2, 0, Math.PI * 2);
    ctx.arc(5, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-8, -12);
    ctx.lineTo(-14, -20);
    ctx.moveTo(8, -12);
    ctx.lineTo(14, -20);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(16, -10);
    ctx.lineTo(13, 8);
    ctx.quadraticCurveTo(0, 20, -13, 8);
    ctx.lineTo(-16, -10);
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
