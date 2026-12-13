export class Sfx {
  private ctx: AudioContext | null = null;
  muted = false;
  private lastTick = 0;

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.lastTick = 0;
  }

  unlock(): void {
    const ctx = this.ensure();
    if (ctx?.state === 'suspended') void ctx.resume().catch(() => undefined);
  }

  click(): void {
    this.tone(920, 0.045, 'square', 0.035, 480);
  }

  lock(): void {
    this.tone(150, 0.16, 'sawtooth', 0.05, 48);
    this.tone(70, 0.2, 'sine', 0.07);
  }

  win(): void {
    this.tone(523, 0.1, 'square', 0.045);
    window.setTimeout(() => this.tone(659, 0.1, 'square', 0.045), 90);
    window.setTimeout(() => this.tone(784, 0.16, 'square', 0.05), 180);
  }

  lose(): void {
    this.tone(220, 0.16, 'triangle', 0.05, 90);
  }

  clash(): void {
    this.tone(196, 0.14, 'sawtooth', 0.05, 70);
    this.tone(233, 0.14, 'square', 0.03, 90);
  }

  shatter(): void {
    this.tone(110, 0.35, 'sawtooth', 0.07, 32);
    this.noise(0.28);
    window.setTimeout(() => this.tone(880, 0.12, 'square', 0.04), 80);
  }

  updateTicks(remainMs: number, active: boolean): void {
    if (!active || this.muted || remainMs <= 0) return;
    const interval = Math.max(70, Math.min(860, remainMs / 8));
    const now = performance.now();
    if (now - this.lastTick < interval) return;
    this.lastTick = now;
    const urgent = remainMs < 1800;
    this.tone(urgent ? 980 : 540, 0.028, 'square', urgent ? 0.04 : 0.025);
  }

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (this.ctx) return this.ctx;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    try {
      this.ctx = new Ctx();
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, slideTo?: number): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo && slideTo > 0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noise(dur: number): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const length = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = ctx.createBufferSource();
    const amp = ctx.createGain();
    src.buffer = buffer;
    amp.gain.setValueAtTime(0.08, ctx.currentTime);
    src.connect(amp);
    amp.connect(ctx.destination);
    src.start();
  }
}

export const sfx = new Sfx();
