import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type InstallDeps, installVirtualCamera } from './install';

const ID = 'virtual-id';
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
  const bridge = {
    describe: vi.fn(async (): Promise<typeof identity | null> => identity),
    open: vi.fn(async () => ({
      track: new FakeTrack('video', 'virtual') as unknown as MediaStreamTrack,
      settings: () => ({ width: 1280, height: 720, frameRate: 30 }),
      resize: vi.fn(),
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
  return { target, native, enumerate, bridge, release, nativeTracks };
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

  it('is available without a physical camera unless the site is blocked', async () => {
    ctx = setup({ permission: 'prompt', devices: [] });
    expect(await list()).toHaveLength(1);
    ctx = setup({ permission: 'denied', devices: [] });
    expect(await list()).toHaveLength(0);
  });

  it('returns only native devices when the extension does not answer', async () => {
    ctx.bridge.describe.mockResolvedValue(null);
    expect(await list()).toEqual(['FaceTime']);
    await ctx.target.getUserMedia(pick);
    expect(ctx.native).toHaveBeenCalledOnce();
  });
});
