import { beforeEach, expect, it, vi } from 'vitest';
import { Effects } from './effects';
import type { Mask } from './protocol';

const aura = vi.hoisted(() => ({ draw: vi.fn() }));
vi.mock('./aura', () => ({
  Aura: class {
    draw = aura.draw;
    dispose() {}
  },
}));

const mask: Mask = { data: new Uint8Array(1), width: 1, height: 1 };
const ctx = {
  canvas: { width: 16, height: 9 },
  drawImage: vi.fn(),
  fillRect: vi.fn(),
} as unknown as OffscreenCanvasRenderingContext2D;
let effects: Effects;

/** Strength of the aura in each frame of a stretch of video, 0 when it was not drawn. */
const play = (fromMs: number, toMs: number, person: Mask | null = mask) => {
  const levels: number[] = [];
  for (let now = fromMs; now < toMs; now += 20) {
    aura.draw.mockClear();
    effects.draw(ctx, person, now);
    levels.push(aura.draw.mock.calls[0]?.[2] ?? 0);
  }
  return levels;
};
const biggestJump = (levels: number[]) =>
  Math.max(...levels.slice(1).map((level, i) => Math.abs(level - (levels[i] ?? 0))));

beforeEach(() => {
  effects = new Effects();
  play(9900, 10_000);
});

it('runs an aura for three seconds, fading in and out', () => {
  expect(effects.needsPerson).toBe(false);
  effects.start('aura');
  expect(effects.needsPerson).toBe(true);
  const levels = play(10_000, 13_100);
  expect(Math.max(...levels)).toBeCloseTo(0.8);
  expect(biggestJump(levels)).toBeLessThan(0.05);
  expect(levels.at(-1)).toBe(0);
  expect(effects.needsPerson).toBe(false);
});

it('starting again or clearing half way never jumps', () => {
  effects.start('aura');
  const levels = play(10_000, 12_800);
  effects.start('aura');
  levels.push(...play(12_800, 14_000));
  effects.clear();
  levels.push(...play(14_000, 14_500));
  expect(biggestJump(levels)).toBeLessThan(0.05);
  expect(levels.at(-1)).toBe(0);
});

it('waits for the outline of the person before fading in', () => {
  effects.start('aura');
  expect(Math.max(...play(10_000, 10_300, null))).toBe(0);
  expect(play(10_300, 10_320)[0]).toBeLessThan(0.05);
});

it('flashes for half a second', () => {
  effects.start('flash');
  effects.draw(ctx, null, 10_000);
  expect(ctx.fillRect).toHaveBeenCalledOnce();
  effects.draw(ctx, null, 10_500);
  expect(ctx.fillRect).toHaveBeenCalledOnce();
});
