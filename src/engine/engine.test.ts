import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Browser } from 'wxt/browser';
import {
  type EngineState,
  STUDIO_PORT,
  type StudioCommand,
  type StudioEvent,
} from '../messaging/studio-protocol';
import type { Overlay } from '../shared/overlay';
import { DEFAULT_SETTINGS } from '../shared/settings';
import type { SourceHandle } from '../sources/handle';
import { Engine } from './engine';

const handle = vi.hoisted(() => ({
  picture: { kind: 'card' as const, text: '' },
  close: vi.fn(),
  adapt: vi.fn(),
}));
const files = vi.hoisted(() => ({
  load: vi.fn(),
  read: vi.fn(async (id: string) => (id === 'gone' ? undefined : new Blob([id]))),
  remove: vi.fn(async () => {}),
}));
vi.mock('../storage/overlay-files', () => ({
  readOverlayFile: files.read,
  deleteOverlayFile: files.remove,
  keepOverlayFiles: async () => {},
}));
vi.mock('./pipeline', () => ({
  Pipeline: class {
    update() {}
    show() {}
    loadOverlay = files.load;
  },
}));
vi.mock('../sources/open', () => ({ openSource: async (): Promise<SourceHandle> => handle }));

const ORIGIN = 'chrome-extension://test';
let state: EngineState;
let send: (command: StudioCommand) => void;
let engine: Engine;

beforeEach(async () => {
  handle.close.mockClear();
  handle.adapt.mockClear();
  files.load.mockClear();
  files.remove.mockClear();
  engine = new Engine(
    ORIGIN,
    {
      version: 1,
      settings: DEFAULT_SETTINGS,
      source: null,
      webcam: null,
      overlays: [],
    },
    ['https://meet.google.com/*', 'https://teams.microsoft.com/*'],
  );
  engine.connect({
    name: STUDIO_PORT,
    sender: { origin: ORIGIN },
    onDisconnect: { addListener: () => {} },
    onMessage: {
      addListener: (listener: typeof send) => {
        send = listener;
      },
    },
    postMessage: (event: StudioEvent) => {
      state = event.state;
    },
  } as unknown as Browser.runtime.Port);
  send({ type: 'set-source', source: { kind: 'screen' } });
  send({ type: 'start' });
  await vi.waitFor(() => expect(state.source).toEqual({ kind: 'screen' }));
});

describe('Engine', () => {
  it('ends a screen capture when the camera stops, even with the studio open', () => {
    send({ type: 'stop' });
    expect(handle.close).toHaveBeenCalledOnce();
    expect(state).toMatchObject({ running: false, source: null });
  });

  it('stops when the last site is deactivated', () => {
    engine.setSites(['https://teams.microsoft.com/*']);
    expect(state.running).toBe(true);
    engine.setSites([]);
    expect(state.running).toBe(false);
    expect(handle.close).toHaveBeenCalledOnce();
  });

  it('asks an open capture for the new output, and only when it changed', () => {
    send({ type: 'set-settings', settings: { ...DEFAULT_SETTINGS, mirror: true } });
    expect(handle.adapt).not.toHaveBeenCalled();
    send({ type: 'set-settings', settings: { ...DEFAULT_SETTINGS, frameRate: 60 } });
    expect(handle.adapt).toHaveBeenCalledWith(expect.objectContaining({ frameRate: 60 }));
  });

  const image = (id: string, change: Partial<Overlay> = {}) =>
    ({
      kind: 'image',
      id,
      name: id,
      aspect: 1,
      x: 0.5,
      y: 0.5,
      size: 30,
      opacity: 100,
      visible: true,
      ...change,
    }) as Overlay;

  it('reads the file of an overlay once and deletes it with the overlay', async () => {
    send({ type: 'set-overlays', overlays: [image('a')] });
    await vi.waitFor(() => expect(files.load).toHaveBeenCalledWith('a', expect.any(Blob)));
    send({ type: 'set-overlays', overlays: [image('a', { x: 0.2 })] });
    expect(state.overlays[0]?.x).toBe(0.2);
    expect(files.remove).not.toHaveBeenCalled();
    send({ type: 'set-overlays', overlays: [] });
    expect(files.remove).toHaveBeenCalledWith('a');
    expect(files.load).toHaveBeenCalledOnce();
  });

  it('reports an overlay whose file is gone until it is removed', async () => {
    send({ type: 'set-overlays', overlays: [image('gone')] });
    await vi.waitFor(() => expect(state.missingOverlays).toEqual(['gone']));
    send({ type: 'set-overlays', overlays: [] });
    expect(state.missingOverlays).toEqual([]);
  });
});
