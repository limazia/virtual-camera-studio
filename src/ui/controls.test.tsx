import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, expect, it, vi } from 'vitest';
import type { EngineState } from '../messaging/studio-protocol';

let StartButton: typeof import('./controls').StartButton;
beforeAll(async () => {
  vi.stubGlobal('BroadcastChannel', class {});
  ({ StartButton } = await import('./controls'));
});

const button = (state: Partial<EngineState>) =>
  renderToStaticMarkup(<StartButton state={{ sourceError: null, ...state } as EngineState} />);

it('always lets a running camera stop, and only starts with a working source', () => {
  const source = { kind: 'pattern' } as const;
  expect(button({ running: true, source: null })).not.toContain('disabled=""');
  expect(button({ running: false, source })).not.toContain('disabled=""');
  expect(button({ running: false, source: null })).toContain('disabled=""');
  expect(button({ running: false, source, sourceError: 'device-busy' })).toContain('disabled=""');
});
