import { describe, expect, it } from 'vitest';
import type { Look } from '../shared/settings';
import { placeSource, pushSource, roomToMove } from './geometry';

const OUTPUT = { width: 1280, height: 720 };
const PORTRAIT = { width: 1000, height: 2000 };
const view = (change: Partial<Look> = {}) => ({
  fit: 'cover' as const,
  rotation: 0 as const,
  mirror: false,
  framing: { x: 0.5, y: 0.5, zoom: 100 },
  ...change,
});

describe('framing', () => {
  it('shows the chosen edge and never leaves a gap', () => {
    const top = placeSource(PORTRAIT, OUTPUT, view({ framing: { x: 0.5, y: 0, zoom: 100 } }));
    expect(top.y).toBe(-360);
    const bottom = placeSource(PORTRAIT, OUTPUT, view({ framing: { x: 0.5, y: 1, zoom: 100 } }));
    expect(bottom.y + bottom.height).toBe(360);
  });

  it('follows the pointer pixel by pixel and stops at the edge', () => {
    const before = placeSource(PORTRAIT, OUTPUT, view());
    const framing = pushSource(PORTRAIT, OUTPUT, view(), { x: 30, y: 100 });
    const after = placeSource(PORTRAIT, OUTPUT, view({ framing }));
    expect(after.y - before.y).toBeCloseTo(100);
    expect(after.x).toBe(before.x);
    expect(pushSource(PORTRAIT, OUTPUT, view(), { x: 0, y: 9999 }).y).toBe(0);
  });

  it('moves the way the viewer sees it when mirrored or turned', () => {
    const zoomed = { framing: { x: 0.5, y: 0.5, zoom: 200 } };
    const push = { x: 50, y: 0 };
    expect(pushSource(OUTPUT, OUTPUT, view(zoomed), push).x).toBeLessThan(0.5);
    expect(pushSource(OUTPUT, OUTPUT, view({ ...zoomed, mirror: true }), push).x).toBeGreaterThan(
      0.5,
    );
    // A quarter turn puts the top of the source on the right.
    const turned = pushSource(OUTPUT, OUTPUT, view({ ...zoomed, rotation: 90 }), push);
    expect(turned.x).toBeCloseTo(0.5);
    expect(turned.y).toBeGreaterThan(0.5);
  });

  it('has nowhere to go when the shapes match, and room again with zoom', () => {
    expect(roomToMove(OUTPUT, OUTPUT, view())).toEqual({ x: 0, y: 0 });
    const zoomed = view({ framing: { x: 0.5, y: 0.5, zoom: 150 } });
    expect(roomToMove(OUTPUT, OUTPUT, zoomed)).toEqual({ x: 640, y: 360 });
  });
});
