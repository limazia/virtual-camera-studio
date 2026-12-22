import { describe, expect, it } from 'vitest';
import { DEFAULT_GESTURES } from './gestures';
import { parseSavedState } from './saved-state';
import { DEFAULT_SETTINGS, toOutput } from './settings';

describe('toOutput', () => {
  it.each([
    [720, '16:9', 1280, 720],
    [480, '16:9', 854, 480],
    [1080, '4:3', 1440, 1080],
    [720, '1:1', 720, 720],
    [1080, '9:16', 1080, 1920],
  ] as const)('%ip %s', (resolution, ratio, width, height) => {
    const output = toOutput({ ...DEFAULT_SETTINGS, resolution, ratio, frameRate: 60 });
    expect(output).toEqual({ width, height, frameRate: 60 });
  });
});

describe('parseSavedState', () => {
  it('falls back to defaults on missing or damaged data', () => {
    const fallback = {
      version: 1,
      settings: DEFAULT_SETTINGS,
      source: null,
      webcam: null,
      overlays: [],
      gestures: DEFAULT_GESTURES,
    };
    for (const value of [
      undefined,
      'x',
      { version: 9 },
      { version: 1, settings: { ratio: 3 }, gestures: 1 },
    ]) {
      expect(parseSavedState(value)).toEqual(fallback);
    }
  });

  it('keeps the good part when the other is damaged', () => {
    const settings = { ...DEFAULT_SETTINGS, mirror: true };
    expect(parseSavedState({ version: 1, settings, source: { kind: 'nope' } }).settings).toEqual(
      settings,
    );
    const source = { kind: 'webcam', deviceId: 'a' };
    expect(parseSavedState({ version: 1, settings: null, source }).source).toEqual(source);
  });

  it('reads the last webcam and does without it in older data', () => {
    expect(parseSavedState({ version: 1, webcam: 'b' }).webcam).toBe('b');
    expect(parseSavedState({ version: 1, webcam: 4 }).webcam).toBeNull();
  });

  it('never resumes a screen capture', () => {
    const saved = { version: 1, settings: DEFAULT_SETTINGS, source: { kind: 'screen' } };
    expect(parseSavedState(saved).source).toBeNull();
  });
});
