import { expect, it } from 'vitest';
import { GestureFilter, type Signal } from './filter';

const FRAME_MS = 33;

/** Feeds one confidence per frame and returns the frames in which the gesture fired. */
function fired(confidences: number[], filter = new GestureFilter(), startMs = 0) {
  return confidences.flatMap((confidence, frame) => {
    const signals: Signal[] = [{ gesture: 'peace', confidence }];
    return filter.update(signals, startMs + frame * FRAME_MS).length ? [frame] : [];
  });
}
const frames = (count: number, confidence: number) => Array<number>(count).fill(confidence);

it('fires once for a gesture that is held, however long', () => {
  expect(fired(frames(90, 0.9))).toEqual([13]);
});

it('ignores a hand that passes by and one the model is unsure about', () => {
  expect(fired([...frames(8, 0.9), ...frames(30, 0)])).toEqual([]);
  expect(fired(frames(60, 0.55))).toEqual([]);
});

it('forgives a few bad frames', () => {
  expect(fired([...frames(8, 0.9), 0, 0, ...frames(20, 0.9)])).toHaveLength(1);
});

it('fires again only after the hand lets go and a moment has passed', () => {
  const filter = new GestureFilter();
  const gesture = frames(20, 0.9);
  expect(fired([...gesture, ...frames(10, 0), ...gesture, ...frames(10, 0)], filter)).toHaveLength(
    2,
  );
  expect(fired(gesture, filter, 2000)).toHaveLength(1);
});

it('does not join two sightings with a gap in between', () => {
  const filter = new GestureFilter();
  fired(frames(8, 0.9), filter);
  expect(fired(frames(3, 0.9), filter, 5000)).toEqual([]);
});

it('recognises a held gesture when a slow computer looks less than twice a second', () => {
  const filter = new GestureFilter();
  const signals: Signal[] = [{ gesture: 'peace', confidence: 0.9 }];
  // A peace sign held for two seconds.
  const seen = [0, 700, 1400].flatMap((nowMs) => filter.update(signals, nowMs));
  expect(seen).toEqual(['peace']);
});

it('counts both hands as one gesture', () => {
  const filter = new GestureFilter();
  const both: Signal[] = [
    { gesture: 'thumbs-up', confidence: 0.7 },
    { gesture: 'thumbs-up', confidence: 0.9 },
  ];
  filter.update(both, 0);
  filter.update(both, 300);
  expect(filter.update(both, 450)).toEqual(['thumbs-up']);
});
