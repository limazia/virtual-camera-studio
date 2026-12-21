import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CameraSender } from './sender';

class FakePeer {
  static last: FakePeer;
  connectionState = 'new';
  signalingState = 'stable';
  localDescription = { sdp: 'offer' };
  onconnectionstatechange = () => {};
  restartIce = vi.fn();
  setLocalDescription = vi.fn(async () => {});
  setRemoteDescription = vi.fn(async () => {});
  close = vi.fn();
  parameters = { encodings: [{}] as Record<string, number>[] };
  addTrack = () => ({
    getParameters: () => this.parameters,
    setParameters: async () => {},
  });
  constructor() {
    FakePeer.last = this;
  }
  become(state: string) {
    this.connectionState = state;
    this.onconnectionstatechange();
  }
}
const OUTPUT = { width: 1280, height: 720, frameRate: 30 };
const track = { clone: () => ({ stop: vi.fn() }) } as unknown as MediaStreamTrack;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('RTCPeerConnection', FakePeer);
  vi.stubGlobal('MediaStream', class {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function setup() {
  const emit = vi.fn();
  const onFailure = vi.fn();
  const sender = new CameraSender(track, OUTPUT, {}, emit, onFailure);
  await vi.advanceTimersByTimeAsync(0);
  return { sender, emit, onFailure, peer: FakePeer.last };
}

describe('CameraSender', () => {
  it('restarts a connection that failed and recovers', async () => {
    const { peer, emit, onFailure } = await setup();
    peer.become('connected');
    peer.become('failed');
    await vi.advanceTimersByTimeAsync(0);
    expect(peer.restartIce).toHaveBeenCalledOnce();
    expect(emit.mock.calls.filter(([event]) => event.type === 'offer')).toHaveLength(2);
    peer.become('connected');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(onFailure).not.toHaveBeenCalled();
  });

  it('gives up when restarts do not help', async () => {
    const { peer, onFailure } = await setup();
    peer.become('connected');
    peer.become('failed');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(peer.restartIce).toHaveBeenCalledTimes(3);
    expect(onFailure).toHaveBeenCalledOnce();
  });

  it('does not send a second offer while the page still owes an answer', async () => {
    const { peer, emit } = await setup();
    const offers = () => emit.mock.calls.filter(([event]) => event.type === 'offer').length;
    peer.become('connected');
    peer.become('failed');
    await vi.advanceTimersByTimeAsync(0);
    peer.signalingState = 'have-local-offer';
    await vi.advanceTimersByTimeAsync(4000);
    expect(offers()).toBe(2);
    peer.signalingState = 'stable';
    await vi.advanceTimersByTimeAsync(4000);
    expect(offers()).toBe(3);
  });

  it('fails at once when it never connected, so the page can try again', async () => {
    const { peer, onFailure } = await setup();
    peer.become('failed');
    expect(onFailure).toHaveBeenCalledOnce();
  });

  it('tells the page about a new output and rescales its request', async () => {
    const { sender, emit, peer } = await setup();
    sender.handle({ type: 'resize', size: { width: 640, height: 360 } });
    const output = { width: 1920, height: 1080, frameRate: 60 };
    sender.setOutput(output);
    await vi.advanceTimersByTimeAsync(0);
    expect(emit).toHaveBeenCalledWith({ type: 'output', output });
    expect(peer.parameters.encodings[0]).toMatchObject({ scaleResolutionDownBy: 3 });
  });
});
