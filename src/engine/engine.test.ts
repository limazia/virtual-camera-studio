import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Browser } from 'wxt/browser';
import {
  type EngineState,
  STUDIO_PORT,
  type StudioCommand,
  type StudioEvent,
} from '../messaging/studio-protocol';
import type { PipelineReport, PipelineState } from '../pipeline/worker-protocol';
import { DEFAULT_GESTURES } from '../shared/gestures';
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
  keep: vi.fn(async (_ids: readonly string[]) => {}),
}));
vi.mock('../storage/overlay-files', () => ({
  readOverlayFile: files.read,
  deleteOverlayFile: files.remove,
  keepOverlayFiles: files.keep,
}));
const closeEngine = vi.hoisted(() => vi.fn());
vi.mock('../messaging/background-client', () => ({ closeEngine }));
const image = vi.hoisted(() => ({
  stored: undefined as File | undefined,
  put: vi.fn(async () => {}),
  remove: vi.fn(async () => {}),
}));
vi.mock('../storage/source-image', () => ({
  MAX_SAVED_IMAGE_BYTES: 10,
  readSourceImage: async () => image.stored,
  putSourceImage: image.put,
  deleteSourceImage: image.remove,
}));
const pipeline = vi.hoisted(() => ({
  update: vi.fn<(state: PipelineState) => void>(),
  report: (_report: PipelineReport) => {},
}));
const playSound = vi.hoisted(() => vi.fn());
vi.mock('./sounds', () => ({ playSound }));
vi.mock('./pipeline', () => ({
  Pipeline: class {
    constructor(_state: PipelineState, onReport: (report: PipelineReport) => void) {
      pipeline.report = onReport;
    }
    update = pipeline.update;
    show() {}
    loadOverlay = files.load;
  },
}));
vi.mock('../sources/open', () => ({ openSource: async (): Promise<SourceHandle> => handle }));

const ORIGIN = 'chrome-extension://test';
let state: EngineState;
let send: (command: StudioCommand) => void;
let engine: Engine;
let closeStudio: () => void;

beforeEach(async () => {
  handle.close.mockClear();
  handle.adapt.mockClear();
  files.load.mockClear();
  files.remove.mockClear();
  files.keep.mockClear();
  closeEngine.mockClear();
  image.remove.mockClear();
  engine = new Engine(
    ORIGIN,
    {
      version: 1,
      settings: DEFAULT_SETTINGS,
      source: null,
      webcam: null,
      overlays: [],
      gestures: DEFAULT_GESTURES,
    },
    ['https://meet.google.com/*', 'https://teams.microsoft.com/*'],
  );
  engine.connect({
    name: STUDIO_PORT,
    sender: { origin: ORIGIN },
    onDisconnect: {
      addListener: (listener: () => void) => {
        closeStudio = listener;
      },
    },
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

  const picture = (id: string, change: Partial<Overlay> = {}) =>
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
    send({ type: 'set-overlays', overlays: [picture('a')] });
    await vi.waitFor(() => expect(files.load).toHaveBeenCalledWith('a', expect.any(Blob)));
    send({ type: 'set-overlays', overlays: [picture('a', { x: 0.2 })] });
    expect(state.overlays[0]?.x).toBe(0.2);
    expect(files.remove).not.toHaveBeenCalled();
    send({ type: 'set-overlays', overlays: [] });
    expect(files.remove).toHaveBeenCalledWith('a');
    expect(files.load).toHaveBeenCalledOnce();
  });

  it('deletes forgotten overlay files only when no studio can be adding one', async () => {
    send({ type: 'set-overlays', overlays: [picture('a')] });
    send({ type: 'stop' });
    expect(files.keep).not.toHaveBeenCalled();
    vi.useFakeTimers();
    try {
      closeStudio();
      await vi.advanceTimersByTimeAsync(5000);
    } finally {
      vi.useRealTimers();
    }
    expect(files.keep).toHaveBeenCalledExactlyOnceWith(['a']);
    expect(closeEngine).toHaveBeenCalledOnce();
  });

  it('reports an overlay whose file is gone until it is removed', async () => {
    send({ type: 'set-overlays', overlays: [picture('gone')] });
    await vi.waitFor(() => expect(state.missingOverlays).toEqual(['gone']));
    send({ type: 'set-overlays', overlays: [] });
    expect(state.missingOverlays).toEqual([]);
  });

  const open = async (name: string, content = 'x') => {
    engine.openFile({ kind: 'image', file: new File([content], name) });
    await vi.waitFor(() => expect(state.source).toEqual({ kind: 'image', name }));
  };

  it('keeps the last picture and opens it again on request', async () => {
    await open('face.png');
    await vi.waitFor(() => expect(state.savedImage).toBe('face.png'));
    send({ type: 'set-source', source: { kind: 'pattern' } });
    await vi.waitFor(() => expect(state.source).toEqual({ kind: 'pattern' }));
    image.put.mockClear();
    send({ type: 'reopen-image' });
    await vi.waitFor(() => expect(state.source).toEqual({ kind: 'image', name: 'face.png' }));
    expect(image.put).not.toHaveBeenCalled();
    send({ type: 'forget-image' });
    expect(state.savedImage).toBeNull();
    expect(image.remove).toHaveBeenCalled();
  });

  it('does not keep a picture that is too heavy, nor offers the one before it', async () => {
    await open('light.png');
    await vi.waitFor(() => expect(state.savedImage).toBe('light.png'));
    await open('heavy.png', 'more than ten bytes');
    await vi.waitFor(() => expect(image.remove).toHaveBeenCalled());
    expect(state.savedImage).toBeNull();
  });

  it('looks for gestures only when they are on and the source can show the user', async () => {
    const gestures = { ...DEFAULT_GESTURES, enabled: true };
    const sent = () => pipeline.update.mock.lastCall?.[0].gestures;
    send({ type: 'set-gestures', gestures });
    expect(sent()).toBeNull();
    send({ type: 'set-source', source: { kind: 'webcam', deviceId: 'a' } });
    await vi.waitFor(() => expect(sent()).toEqual(gestures));
    send({ type: 'set-gestures', gestures: DEFAULT_GESTURES });
    expect(sent()).toBeNull();
  });

  it('plays the sound of a gesture and tells the studio about each one', () => {
    pipeline.report({ type: 'gesture', gesture: 'peace' });
    expect(playSound).toHaveBeenCalledWith('shutter', 80);
    pipeline.report({ type: 'gesture', gesture: 'peace' });
    expect(state.lastGesture).toEqual({ gesture: 'peace', count: 2 });
  });

  it('starts each new file centred, and keeps the framing of the other kinds', async () => {
    const moved = { x: 0, y: 0, zoom: 200 };
    const framing = { image: moved, webcam: moved };
    send({ type: 'set-settings', settings: { ...DEFAULT_SETTINGS, framing } });
    await open('new.png');
    expect(state.settings.framing).toEqual({ webcam: moved });
  });
});
