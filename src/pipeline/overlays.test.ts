import { describe, expect, it, vi } from 'vitest';
import type { ImageOverlay, TextOverlay } from '../shared/overlay';
import { Animation } from './animation';
import { OverlayPictures } from './overlay-pictures';
import { type Measurer, overlaySize } from './overlays';

const WIDE = { width: 1280, height: 720 };
const TALL = { width: 720, height: 1280 };
const place = { id: 'a', x: 0.5, y: 0.5, opacity: 100, visible: true };
const settle = () => new Promise((resolve) => setTimeout(resolve));

/** Every letter is as wide as it is tall. */
const ruler: Measurer = {
  font: '',
  measureText(text: string) {
    return { width: text.length * Number(/([\d.]+)px/.exec(this.font)?.[1]) } as TextMetrics;
  },
};

describe('overlaySize', () => {
  const image = (size: number, aspect: number): ImageOverlay => ({
    ...place,
    kind: 'image',
    name: 'x',
    size,
    aspect,
  });
  const text = (value: string): TextOverlay => ({
    ...place,
    kind: 'text',
    text: value,
    size: 25,
    color: '#ffffff',
    background: null,
  });

  it('never lets a picture outgrow the output, whatever its shape', () => {
    expect(overlaySize(ruler, image(100, 1), WIDE)).toEqual({ width: 720, height: 720 });
    expect(overlaySize(ruler, image(50, 4), WIDE)).toEqual({ width: 640, height: 160 });
    expect(overlaySize(ruler, image(100, 4), TALL)).toEqual({ width: 720, height: 180 });
  });

  it('breaks long text so it fits a tall output', () => {
    const one = overlaySize(ruler, text('oi'), TALL);
    const many = overlaySize(ruler, text('volto em cinco minutos'), TALL);
    expect(many.height).toBeGreaterThan(one.height);
    expect(many.width).toBeLessThanOrEqual(TALL.width);
  });
});

describe('Animation', () => {
  const play = (durationMs: number, count = 3) => {
    const frames: { index: number; duration: number; close: ReturnType<typeof vi.fn> }[] = [];
    const animation = new Animation(
      async (index) => {
        const frame = { index, duration: durationMs * 1000, close: vi.fn() };
        frames.push(frame);
        return frame;
      },
      count,
      () => {},
    );
    return { frames, animation };
  };

  it('keeps its own speed on an output with another rate, and loops', async () => {
    const { frames, animation } = play(40);
    for (let now = 1000; now < 2000; now += 1000 / 30) {
      animation.at(now);
      await settle();
    }
    expect(frames.length).toBeGreaterThanOrEqual(24);
    expect(frames.length).toBeLessThanOrEqual(26);
    expect(frames.slice(0, 4).map(({ index }) => index)).toEqual([0, 1, 2, 0]);
  });

  it('closes every frame once, including one that arrives after the end', async () => {
    const { frames, animation } = play(10);
    animation.at(1000);
    await settle();
    animation.at(1020);
    animation.close();
    await settle();
    expect(frames).toHaveLength(2);
    for (const { close } of frames) expect(close).toHaveBeenCalledOnce();
  });
});

it('closes a picture whose overlay was removed while it was opening', async () => {
  const picture = { at: () => undefined, close: vi.fn() };
  const pictures = new OverlayPictures(async () => picture);
  pictures.keep(['a']);
  const loading = pictures.load('a', new Blob());
  pictures.keep([]);
  await loading;
  expect(picture.close).toHaveBeenCalledOnce();
});
