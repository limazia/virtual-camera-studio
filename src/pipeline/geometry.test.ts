import { describe, expect, it } from 'vitest';
import { fitSize, rotatedBox } from './geometry';

const HD = { width: 1280, height: 720 };

describe('fitSize', () => {
  it('covers by cropping and contains with bars', () => {
    expect(fitSize({ width: 640, height: 480 }, HD, 'cover')).toEqual({ width: 1280, height: 960 });
    expect(fitSize({ width: 640, height: 480 }, HD, 'contain')).toEqual({
      width: 960,
      height: 720,
    });
  });
});

describe('rotatedBox', () => {
  it('swaps the sides on quarter turns only', () => {
    expect(rotatedBox(HD, 180)).toEqual(HD);
    expect(rotatedBox(HD, 90)).toEqual({ width: 720, height: 1280 });
    expect(rotatedBox(HD, 270)).toEqual({ width: 720, height: 1280 });
  });
});
