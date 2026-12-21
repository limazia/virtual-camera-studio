import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, expect, it, vi } from 'vitest';
import type { EngineState } from '../messaging/studio-protocol';

let StartButton: typeof import('./controls').StartButton;
beforeAll(async () => {
  vi.stubGlobal('BroadcastChannel', class {});
  ({ StartButton } = await import('./controls'));
});

const label = (running: boolean) =>
  renderToStaticMarkup(
    <StartButton
      state={{ running, source: { kind: 'screen' } } as EngineState}
      access={{ meet: false, any: false, notice: null, change: async () => {} }}
    />,
  );

it('always offers to stop a running camera, even without site access', () => {
  expect(label(true)).toContain('Parar câmera');
  expect(label(false)).toContain('Ativar no Meet');
});
