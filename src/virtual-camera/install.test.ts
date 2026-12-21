import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RequestedSize } from '../messaging/consumer-protocol';
import { type InstallDeps, installVirtualCamera } from './install';
import { VIRTUAL_ID_PREFIX } from './selection';

class FakeOverconstrainedError extends Error {
  override readonly name = 'OverconstrainedError';
  constructor(readonly constraint: string) {
    super();
  }
}
vi.stubGlobal('OverconstrainedError', FakeOverconstrainedError);

const ID = `${VIRTUAL_ID_PREFIX}-this-site`;
const identity = { deviceId: ID, groupId: 'group' };

class FakeTrack extends EventTarget {
  readyState: 'live' | 'ended' = 'live';
  constructor(
    readonly kind: 'audio' | 'video',
    readonly name: string,
  ) {
    super();
  }
  stop() {
    this.readyState = 'ended';
  }
  clone() {
    return new FakeTrack(this.kind, `${this.name}-clone`);
  }
}
class FakeStream {
  constructor(readonly tracks: FakeTrack[]) {}
  getTracks = () => this.tracks;
  getVideoTracks = () => this.tracks.filter((t) => t.kind === 'video');
  getAudioTracks = () => this.tracks.filter((t) => t.kind === 'audio');
}

const camera = (label: string) => ({ kind: 'videoinput', deviceId: label && 'real', label });

function setup(options: { permission?: PermissionState; devices?: unknown[] } = {}) {
  const nativeTracks: FakeTrack[] = [];
  const native = vi.fn(async (constraints: MediaStreamConstraints) => {
    const tracks = [
      ...(constraints.audio ? [new FakeTrack('audio', 'mic')] : []),
      ...(constraints.video ? [new FakeTrack('video', 'webcam')] : []),
    ];
    nativeTracks.push(...tracks);
    return new FakeStream(tracks);
  });
  const enumerate = vi.fn(async () => options.devices ?? [camera('FaceTime')]);
  const target = { getUserMedia: native, enumerateDevices: enumerate } as unknown as MediaDevices;
  const release = vi.fn();
  const resize = vi.fn<(size: RequestedSize) => void>();
  const bridge = {
    describe: vi.fn(async (): Promise<typeof identity | null> => identity),
    open: vi.fn(async () => ({
      track: new FakeTrack('video', 'virtual') as unknown as MediaStreamTrack,
      output: () => ({ width: 1280, height: 720, frameRate: 30 }),
      resize,
      release,
    })),
  };
  installVirtualCamera({
    target,
    bridge,
    queryCameraPermission: async () => options.permission ?? 'granted',
    createDeviceInfo: (info) => ({ ...info, kind: 'videoinput' }) as unknown as MediaDeviceInfo,
    createStream: (tracks) => new FakeStream(tracks as unknown as FakeTrack[]) as never,
  } satisfies InstallDeps);
  return { target, native, enumerate, bridge, release, resize, nativeTracks };
}

const pick = { video: { deviceId: { exact: ID } } };
let ctx: ReturnType<typeof setup>;
beforeEach(() => {
  ctx = setup();
});

describe('getUserMedia', () => {
  it.each([
    [{ video: true }],
    [{ audio: true }],
    [{ video: { deviceId: { exact: 'real' } } }],
    [{ video: { deviceId: { ideal: ['real', ID] } } }],
    [undefined],
    [{ video: null }],
    [{ video: { deviceId: null } }],
  ])('passes %j to the browser unchanged', async (constraints) => {
    await ctx.target.getUserMedia(constraints as MediaStreamConstraints).catch(() => {});
    expect(ctx.native.mock.calls[0]?.[0]).toBe(constraints);
    expect(ctx.bridge.open).not.toHaveBeenCalled();
  });

  it.each([[ID], [[ID]], [{ exact: ID }], [{ ideal: ID }], [{ exact: [ID, 'real'] }]])(
    'opens the virtual camera for deviceId %j',
    async (deviceId) => {
      const stream = await ctx.target.getUserMedia({ video: { deviceId } });
      expect(stream.getVideoTracks()[0]?.label).toBe('Virtual Camera Studio (extension)');
      expect(stream.getVideoTracks()[0]?.getSettings()).toMatchObject({
        deviceId: ID,
        width: 1280,
      });
      expect(ctx.native).not.toHaveBeenCalled();
    },
  );

  it('rejects when the site has the camera blocked', async () => {
    ctx = setup({ permission: 'denied' });
    await expect(ctx.target.getUserMedia(pick)).rejects.toMatchObject({ name: 'NotAllowedError' });
    expect(ctx.bridge.open).not.toHaveBeenCalled();
  });

  it('asks through the browser once and turns the physical camera off', async () => {
    ctx = setup({ permission: 'prompt', devices: [camera('')] });
    const stream = await ctx.target.getUserMedia({ ...pick, audio: true });
    expect(ctx.native).toHaveBeenCalledOnce();
    expect(ctx.nativeTracks.map((t) => [t.name, t.readyState])).toEqual([
      ['mic', 'live'],
      ['webcam', 'ended'],
    ]);
    expect(stream.getTracks()).toHaveLength(2);
  });

  it('combines the virtual video with native audio', async () => {
    const audio = { echoCancellation: true };
    const stream = await ctx.target.getUserMedia({ ...pick, audio });
    expect(ctx.native).toHaveBeenCalledExactlyOnceWith({ audio });
    expect(stream.getTracks().map((t) => t.kind)).toEqual(['audio', 'video']);
  });

  it('releases the microphone when the virtual camera fails', async () => {
    ctx.bridge.open.mockRejectedValueOnce(new Error('engine'));
    await expect(ctx.target.getUserMedia({ ...pick, audio: true })).rejects.toMatchObject({
      name: 'NotReadableError',
    });
    expect(ctx.nativeTracks[0]?.readyState).toBe('ended');
  });

  it('releases the session only after the track and its clones stop', async () => {
    const track = (await ctx.target.getUserMedia(pick)).getVideoTracks()[0];
    const clone = track?.clone();
    expect(clone?.label).toBe('Virtual Camera Studio (extension)');
    track?.stop();
    track?.stop();
    expect(ctx.release).not.toHaveBeenCalled();
    clone?.stop();
    expect(ctx.release).toHaveBeenCalledOnce();
  });
});

describe('enumerateDevices', () => {
  const list = async () => (await ctx.target.enumerateDevices()).map((d) => d.label);

  it('adds the virtual camera once the site can see camera names', async () => {
    expect(await list()).toEqual(['FaceTime', 'Virtual Camera Studio (extension)']);
  });

  it('stays hidden while names are hidden', async () => {
    ctx = setup({ permission: 'prompt', devices: [camera('')] });
    expect(await list()).toEqual(['']);
  });

  it('is available without a physical camera only where the site is allowed', async () => {
    ctx = setup({ permission: 'granted', devices: [] });
    expect(await list()).toHaveLength(1);
    ctx = setup({ permission: 'prompt', devices: [] });
    expect(await list()).toHaveLength(0);
    ctx = setup({ permission: 'denied', devices: [] });
    expect(await list()).toHaveLength(0);
  });

  it('returns only native devices when the extension never answered', async () => {
    ctx.bridge.describe.mockResolvedValue(null);
    expect(await list()).toEqual(['FaceTime']);
  });

  it('keeps listing a known camera when the extension goes silent', async () => {
    await list();
    ctx.bridge.describe.mockResolvedValue(null);
    expect(await list()).toEqual(['FaceTime', 'Virtual Camera Studio (extension)']);
  });
});

describe('never falling back to the physical webcam', () => {
  it.each([[ID], [{ ideal: ID }], [{ exact: ID }]])(
    'fails instead of forwarding %j when the extension is silent',
    async (deviceId) => {
      ctx.bridge.describe.mockResolvedValue(null);
      await expect(ctx.target.getUserMedia({ video: { deviceId } })).rejects.toMatchObject({
        name: 'NotReadableError',
      });
      expect(ctx.native).not.toHaveBeenCalled();
    },
  );
});

describe('camera behaviour', () => {
  const open = async (video: MediaTrackConstraints = {}) =>
    ctx.target.getUserMedia({ video: { ...pick.video, ...video } });

  it('keeps the camera alive for a cloned stream', async () => {
    const stream = await open();
    const copy = stream.clone();
    expect(copy.getVideoTracks()[0]?.label).toBe('Virtual Camera Studio (extension)');
    stream.getVideoTracks()[0]?.stop();
    expect(ctx.release).not.toHaveBeenCalled();
    copy.clone().getVideoTracks()[0]?.stop();
    copy.getVideoTracks()[0]?.stop();
    expect(ctx.release).toHaveBeenCalledOnce();
  });

  it('reports the full range even when opened small', async () => {
    const track = (await open({ width: 640, height: 360 })).getVideoTracks()[0];
    expect(track?.getSettings()).toMatchObject({ width: 640, height: 360 });
    expect(track?.getCapabilities()).toMatchObject({ width: { max: 1280 }, height: { max: 720 } });
    expect(track?.getConstraints()).toMatchObject({ width: 640, height: 360 });
  });

  it('serves the largest size among live clones', async () => {
    const track = (await open()).getVideoTracks()[0];
    const thumbnail = track?.clone();
    await thumbnail?.applyConstraints({ width: 320, height: 180 });
    expect(ctx.resize).toHaveBeenLastCalledWith({});
    track?.stop();
    expect(ctx.resize).toHaveBeenLastCalledWith({ width: 320, height: 180 });
  });

  it('rejects sizes the studio is not producing, as a camera would', async () => {
    await expect(open({ width: { exact: 1920 } })).rejects.toMatchObject({
      name: 'OverconstrainedError',
      constraint: 'width',
    });
    expect(ctx.release).toHaveBeenCalledOnce();
    const track = (await open({ width: { ideal: 1920 } })).getVideoTracks()[0];
    await expect(track?.applyConstraints({ height: { min: 1080 } })).rejects.toMatchObject({
      constraint: 'height',
    });
    expect(track?.getConstraints()).toMatchObject({ width: { ideal: 1920 } });
  });

  it('accepts a huge ideal size used to mean the maximum', async () => {
    await open({ width: { ideal: 100_000 } });
    expect(ctx.bridge.open).toHaveBeenCalledWith({ width: 16_384 });
  });
});
