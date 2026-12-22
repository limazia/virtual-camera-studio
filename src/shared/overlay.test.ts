import { expect, it } from 'vitest';
import { MAX_OVERLAYS, overlaysSchema } from './overlay';
import { parseSavedState } from './saved-state';

const text = {
  kind: 'text',
  id: 'a',
  x: 0.5,
  y: 0.5,
  size: 20,
  opacity: 100,
  visible: true,
  text: 'Oi',
  color: '#ffffff',
  background: null,
};

it('drops only the damaged overlays of a saved state', () => {
  const overlays = [text, { ...text, id: 'b', x: 7 }, 'junk', { ...text, id: 'c' }];
  const saved = parseSavedState({ version: 1, webcam: null, overlays });
  expect(saved.overlays.map(({ id }) => id)).toEqual(['a', 'c']);
});

it('reads a state saved before overlays existed', () => {
  expect(parseSavedState({ version: 1, webcam: 'cam' })).toMatchObject({
    webcam: 'cam',
    overlays: [],
  });
});

it('refuses more overlays than the limit', () => {
  const many = Array.from({ length: MAX_OVERLAYS + 1 }, (_, i) => ({ ...text, id: `${i}` }));
  expect(overlaysSchema.safeParse(many).success).toBe(false);
  expect(overlaysSchema.safeParse(many.slice(1)).success).toBe(true);
});
