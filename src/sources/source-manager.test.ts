import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import type { Picture } from '../pipeline/worker-protocol';
import { StudioError } from '../shared/errors';
import type { SourceRequest } from '../shared/source';
import type { SourceHandle } from './handle';
import { SourceManager, type SourceView } from './source-manager';

const webcam = (deviceId: string): SourceRequest => ({ kind: 'webcam', deviceId });
const SCREEN: SourceRequest = { kind: 'screen' };
const flush = () => new Promise((resolve) => setTimeout(resolve));
const ON = { visible: true, held: true };

interface Attempt {
  request: SourceRequest;
  signal: AbortSignal;
  track: EventTarget;
  handle: SourceHandle & { close: ReturnType<typeof vi.fn> };
  finish: () => Promise<unknown>;
  fail: (error: Error) => Promise<unknown>;
}
let opened: Attempt[];
let view: SourceView;
let onPicture: Mock<(picture: Picture) => void>;
let manager: SourceManager;
const at = (index: number) => opened[index] as Attempt;

beforeEach(() => {
  opened = [];
  onPicture = vi.fn();
  manager = new SourceManager(
    (request, signal) =>
      new Promise((resolve, reject) => {
        const track = new EventTarget();
        const handle = {
          picture: { kind: 'card' as const, text: `picture ${opened.length}` },
          track: track as MediaStreamTrack,
          close: vi.fn(),
        };
        opened.push({
          request,
          signal,
          track,
          handle,
          finish: () => {
            resolve(handle);
            return flush();
          },
          fail: (error) => {
            reject(error);
            return flush();
          },
        });
      }),
    onPicture,
    (next) => {
      view = next;
    },
  );
  manager.setDemand(ON);
});

describe('SourceManager', () => {
  it('keeps the current source until the next one is ready', async () => {
    manager.select(webcam('a'));
    await at(0).finish();
    manager.select(webcam('b'));
    expect(view).toMatchObject({ source: webcam('a'), opening: 'webcam' });
    expect(at(0).handle.close).not.toHaveBeenCalled();
    await at(1).finish();
    expect(at(0).handle.close).toHaveBeenCalledOnce();
    expect(view).toMatchObject({ source: webcam('b'), opening: null });
    expect(onPicture).toHaveBeenLastCalledWith(at(1).handle.picture);
  });

  it('keeps only the last choice when switching quickly', async () => {
    manager.select(webcam('a'));
    manager.select(webcam('b'));
    expect(at(0).signal.aborted).toBe(true);
    await at(1).finish();
    await at(0).finish();
    expect(at(0).handle.close).toHaveBeenCalledOnce();
    expect(at(1).handle.close).not.toHaveBeenCalled();
    expect(view.source).toEqual(webcam('b'));
  });

  it('returns to the previous source when the picker is cancelled', async () => {
    manager.select(webcam('a'));
    await at(0).finish();
    manager.select(SCREEN);
    await at(1).fail(new StudioError('cancelled'));
    expect(view).toMatchObject({ source: webcam('a'), opening: null, error: null });
    expect(at(0).handle.close).not.toHaveBeenCalled();
  });

  it('turns the webcam off while unseen and back on afterwards', async () => {
    manager.select(webcam('a'));
    await at(0).finish();
    manager.setDemand({ visible: false, held: true });
    expect(at(0).handle.close).toHaveBeenCalledOnce();
    expect(view.source).toEqual(webcam('a'));
    manager.setDemand(ON);
    expect(at(1).request).toEqual(webcam('a'));
  });

  it('turns the webcam off when it was still opening', async () => {
    manager.select(webcam('a'));
    manager.setDemand({ visible: false, held: true });
    await at(0).finish();
    expect(at(0).handle.close).toHaveBeenCalledOnce();
    expect(view.handle).toBeNull();
  });

  it('remembers a webcam chosen while unseen without opening it', () => {
    manager.setDemand({ visible: false, held: false });
    manager.select(webcam('a'));
    expect(opened).toHaveLength(0);
    manager.setDemand(ON);
    expect(at(0).request).toEqual(webcam('a'));
  });

  it('keeps a capture while hidden, and forgets it once nothing holds it', async () => {
    manager.select(SCREEN);
    await at(0).finish();
    manager.setDemand({ visible: false, held: true });
    expect(at(0).handle.close).not.toHaveBeenCalled();
    manager.setDemand({ visible: false, held: false });
    expect(at(0).handle.close).toHaveBeenCalledOnce();
    expect(view.source).toBeNull();
    manager.setDemand(ON);
    expect(opened).toHaveLength(1);
  });

  it('releases a capture on request, but not other sources', async () => {
    manager.select(SCREEN);
    await at(0).finish();
    manager.releaseCapture();
    expect(at(0).handle.close).toHaveBeenCalledOnce();
    expect(view.source).toBeNull();
    manager.select(webcam('a'));
    await at(1).finish();
    manager.releaseCapture();
    expect(at(1).handle.close).not.toHaveBeenCalled();
  });

  it('reopens the webcam when the picker is cancelled after the page was hidden', async () => {
    manager.select(webcam('a'));
    await at(0).finish();
    manager.select(SCREEN);
    manager.setDemand({ visible: false, held: true });
    manager.setDemand(ON);
    await at(1).fail(new StudioError('cancelled'));
    expect(at(2).request).toEqual(webcam('a'));
  });

  it('keeps a webcam choice when the page is hidden before it opens', async () => {
    manager.select({ kind: 'pattern' });
    await at(0).finish();
    manager.select(webcam('a'));
    manager.setDemand({ visible: false, held: true });
    expect(view).toMatchObject({ source: webcam('a'), opening: null });
    manager.setDemand(ON);
    expect(at(2).request).toEqual(webcam('a'));
  });

  it('keeps the working source when another one fails to open', async () => {
    manager.select(webcam('a'));
    await at(0).finish();
    onPicture.mockClear();
    manager.select(webcam('b'));
    await at(1).fail(new StudioError('device-busy'));
    expect(at(0).handle.close).not.toHaveBeenCalled();
    expect(onPicture).not.toHaveBeenCalled();
    expect(view).toMatchObject({
      source: webcam('a'),
      opening: null,
      error: null,
      failedSwitch: { kind: 'webcam', code: 'device-busy' },
    });
    manager.select(webcam('c'));
    expect(view.failedSwitch).toBeNull();
  });

  it('reports failures without retrying on its own', async () => {
    manager.select(webcam('a'));
    await at(0).fail(new StudioError('device-busy'));
    expect(view).toMatchObject({ source: webcam('a'), error: 'device-busy', handle: null });
    manager.setDemand(ON);
    expect(opened).toHaveLength(1);
    manager.retry();
    await at(1).finish();
    expect(view.error).toBeNull();
    at(1).track.dispatchEvent(new Event('ended'));
    expect(view.error).toBe('source-ended');
    expect(at(1).handle.close).toHaveBeenCalledOnce();
  });
});
