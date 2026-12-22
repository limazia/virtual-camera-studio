import { beforeEach, expect, it, vi } from 'vitest';
import { DEFAULT_GESTURES } from '../shared/gestures';
import type { RecogniserAnswer, RecogniserRequest } from './protocol';
import { GestureTracker } from './tracker';

const effects = vi.hoisted(() => ({ start: vi.fn(), clear: vi.fn() }));
vi.mock('./effects', () => ({
  Effects: class {
    needsPerson = false;
    start = effects.start;
    clear = effects.clear;
    prepare = async () => {};
    dispose() {}
  },
}));
const recogniser = vi.hoisted(() => ({
  say: (_answer: RecogniserAnswer) => {},
  ask: vi.fn<(request: RecogniserRequest) => void>(),
  terminate: vi.fn(),
}));
vi.mock('./recogniser.worker?worker', () => ({
  default: class {
    onmessage = (_event: { data: RecogniserAnswer }) => {};
    postMessage = recogniser.ask;
    terminate = recogniser.terminate;
    constructor() {
      recogniser.say = (data) => this.onmessage({ data });
    }
  },
}));

const frame = { clone: () => ({}) } as VideoFrame;
const onReady = vi.fn();
const onGesture = vi.fn();
let tracker: GestureTracker;

beforeEach(async () => {
  vi.clearAllMocks();
  tracker = new GestureTracker(structuredClone(DEFAULT_GESTURES), onReady, onGesture);
  const loaded = tracker.init();
  expect(onReady).not.toHaveBeenCalled();
  recogniser.say({ type: 'ready' });
  await loaded;
  expect(onReady).toHaveBeenCalledOnce();
});

/** Shows a hand for longer than a gesture has to be held. */
async function show(shape: string) {
  for (let ms = 0; ms <= 600; ms += 100) {
    const seen = tracker.process(frame, ms * 1000);
    recogniser.say({ type: 'sighting', sighting: { hands: [{ shape, score: 0.9 }], mask: null } });
    await seen;
  }
}

it.each([
  ['Victory', 'peace', 'flash'],
  ['Thumb_Up', 'thumbs-up', 'aura'],
] as const)('%s starts its effect once', async (shape, gesture, effect) => {
  await show(shape);
  expect(onGesture.mock.calls).toEqual([[gesture]]);
  expect(effects.start.mock.calls).toEqual([[effect]]);
});

it('an open hand clears the effects', async () => {
  await show('Open_Palm');
  expect(onGesture).toHaveBeenCalledWith('open-hand');
  expect(effects.clear).toHaveBeenCalledOnce();
});

it('ignores other shapes and gestures that are turned off, which can still be tried', async () => {
  tracker.settings.reactions.peace.enabled = false;
  await show('Closed_Fist');
  await show('Victory');
  expect(onGesture).not.toHaveBeenCalled();
  expect(effects.start).not.toHaveBeenCalled();
  tracker.perform('peace');
  expect(onGesture).toHaveBeenCalledWith('peace');
  expect(effects.start).toHaveBeenCalledWith('flash');
});

it('answers whoever is waiting when it is turned off or fails', async () => {
  const failed = tracker.process(frame, 0);
  recogniser.say({ type: 'failed', message: 'no graphics card' });
  await expect(failed).rejects.toThrow('no graphics card');
  const waiting = tracker.process(frame, 0);
  tracker.dispose();
  await expect(waiting).resolves.toBeNull();
  expect(recogniser.terminate).toHaveBeenCalledOnce();
});
