import { Aura } from './aura';
import type { Mask } from './protocol';

const FLASH_MS = 500;
const FLASH_STRENGTH = 0.9;
const AURA_MS = 3000;
const AURA_FADE_MS = 400;
const AURA_STRENGTH = 0.8;

const limit = (value: number) => Math.min(1, Math.max(0, value));

/** Draws the effects that gestures start, over the picture on the canvas. */
export class Effects {
  private readonly aura = new Aura();
  private flashSince = Number.NEGATIVE_INFINITY;
  private auraSince = 0;
  private auraUntil = 0;
  /** 0 to 1. It moves towards its goal, so starting again or clearing half way never jumps. */
  private auraLevel = 0;
  private drawnMs = 0;
  private readonly starting = new Set<'flash' | 'aura'>();

  prepare(): Promise<void> {
    return this.aura.prepare();
  }

  /** Time counts from the next picture: on a slow computer a gesture is known only later. */
  start(effect: 'flash' | 'aura'): void {
    this.starting.add(effect);
  }

  /** The aura fades. A flash is over sooner than it could fade. */
  clear(): void {
    this.starting.delete('aura');
    this.auraUntil = 0;
  }

  get needsPerson(): boolean {
    return this.starting.has('aura') || this.auraLevel > 0 || this.auraUntil > this.drawnMs;
  }

  draw(ctx: OffscreenCanvasRenderingContext2D, mask: Mask | null, nowMs: number): void {
    if (this.starting.delete('flash')) this.flashSince = nowMs;
    if (this.starting.delete('aura')) {
      if (!this.needsPerson) this.auraSince = nowMs;
      this.auraUntil = nowMs + AURA_MS - AURA_FADE_MS;
    }
    const step = Math.max(0, nowMs - this.drawnMs) / AURA_FADE_MS;
    this.drawnMs = nowMs;
    if (nowMs >= this.auraUntil) this.auraLevel = limit(this.auraLevel - step);
    // Without the outline there is nothing to show yet, and the fade in would be lost.
    else if (mask) this.auraLevel = limit(this.auraLevel + step);
    if (mask && this.auraLevel > 0) {
      this.aura.draw(ctx, mask, this.auraLevel * AURA_STRENGTH, nowMs - this.auraSince);
    }
    const flashed = (nowMs - this.flashSince) / FLASH_MS;
    if (flashed < 1) flash(ctx, FLASH_STRENGTH * flashFall(flashed));
  }

  dispose(): void {
    this.aura.dispose();
  }
}

/** Full at once, then a fast fall with a long tail, like an eye recovering from a camera flash. */
export const flashFall = (progress: number) => (1 - limit(progress)) ** 3;

function flash(ctx: OffscreenCanvasRenderingContext2D, strength: number): void {
  // Overexposure first, veil second: a veil alone looks like fog, with grey shadows.
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = strength;
  ctx.drawImage(ctx.canvas, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = strength ** 2;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.globalAlpha = 1;
}
