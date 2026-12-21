import { describe, expect, it, vi } from 'vitest';
import { coverRect } from '../pipeline/geometry';
import { StudioError } from '../shared/errors';
import { SourceManager } from './source-manager';

class FakeTrack extends EventTarget {
  readyState = 'live';
  stop = vi.fn(() => {
    this.readyState = 'ended';
  });
}
const webcam = (deviceId: string) => ({ kind: 'webcam' as const, deviceId });
const flush = () => new Promise((resolve) => setTimeout(resolve));

function setup() {
  const opened: { id: string; track: FakeTrack; finish: () => void; fail: (e: Error) => void }[] =
    [];
  const open = vi.fn(
    ({ deviceId }: { deviceId: string }) =>
      new Promise<MediaStreamTrack>((resolve, reject) => {
        const track = new FakeTrack();
        const result = track as unknown as MediaStreamTrack;
        opened.push({ id: deviceId, track, finish: () => resolve(result), fail: reject });
      }),
  );
  const onChange = vi.fn();
  return { opened, open, onChange, manager: new SourceManager(open, onChange) };
}

describe('SourceManager', () => {
  it('opens once and reports the live track', async () => {
    const { manager, opened, open, onChange } = setup();
    manager.update(webcam('a'));
    manager.update(webcam('a'));
    opened[0]?.finish();
    await flush();
    expect(open).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenLastCalledWith({ status: 'live', track: opened[0]?.track });
  });

  it('keeps only the last choice when switching quickly', async () => {
    const { manager, opened, onChange } = setup();
    manager.update(webcam('a'));
    manager.update(webcam('b'));
    opened[1]?.finish();
    opened[0]?.finish();
    await flush();
    expect(opened[0]?.track.stop).toHaveBeenCalledOnce();
    expect(opened[1]?.track.stop).not.toHaveBeenCalled();
    expect(onChange).toHaveBeenLastCalledWith({ status: 'live', track: opened[1]?.track });
  });

  it('turns the webcam off when nobody needs it, even while opening', async () => {
    const { manager, opened, onChange } = setup();
    manager.update(webcam('a'));
    opened[0]?.finish();
    await flush();
    manager.update(null);
    expect(opened[0]?.track.stop).toHaveBeenCalledOnce();
    manager.update(webcam('a'));
    manager.update(null);
    opened[1]?.finish();
    await flush();
    expect(opened[1]?.track.stop).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenLastCalledWith({ status: 'idle' });
  });

  it('reports failures and an unplugged webcam, and can retry', async () => {
    const { manager, opened, onChange } = setup();
    manager.update(webcam('a'));
    opened[0]?.fail(new StudioError('device-busy'));
    await flush();
    expect(onChange).toHaveBeenLastCalledWith({ status: 'error', code: 'device-busy' });
    manager.update(webcam('a'));
    expect(opened).toHaveLength(1);
    manager.retry(webcam('a'));
    opened[1]?.finish();
    await flush();
    opened[1]?.track.dispatchEvent(new Event('ended'));
    expect(onChange).toHaveBeenLastCalledWith({ status: 'error', code: 'source-ended' });
  });
});

describe('coverRect', () => {
  it('fills the output and crops the excess evenly', () => {
    expect(coverRect(640, 480, 1280, 720)).toEqual({ x: 0, y: -120, width: 1280, height: 960 });
    expect(coverRect(1920, 1080, 1280, 720)).toEqual({ x: 0, y: 0, width: 1280, height: 720 });
  });
});
