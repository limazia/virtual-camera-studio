import { expect, it, vi } from 'vitest';
import type { ConsumerEvent } from '../messaging/consumer-protocol';
import { receiveCamera } from './receiver';

it('reports a connection lost after it worked, once, and not after release', async () => {
  let peer: FakePeer;
  class FakePeer {
    ontrack?: (event: unknown) => void;
    close = vi.fn();
    constructor() {
      peer = this;
    }
  }
  const open = async () => {
    let emit: (event: ConsumerEvent) => void = () => {};
    const channel = {
      send: vi.fn(),
      close: vi.fn(),
      onEvent: (listener: typeof emit) => {
        emit = listener;
      },
    };
    const onLost = vi.fn();
    const session = receiveCamera(
      channel,
      {},
      {
        PeerConnection: FakePeer as unknown as typeof RTCPeerConnection,
        onLost,
      },
    );
    peer.ontrack?.({ track: { muted: false }, receiver: {} });
    return { session: await session, onLost, channel, emit: (event: ConsumerEvent) => emit(event) };
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve));

  const lost = await open();
  lost.emit({ type: 'error', code: 'connection-failed' });
  lost.emit({ type: 'error', code: 'engine-unavailable' });
  await settle();
  expect(lost.onLost).toHaveBeenCalledOnce();

  const released = await open();
  released.session.release();
  released.emit({ type: 'error', code: 'connection-failed' });
  await settle();
  expect(released.onLost).not.toHaveBeenCalled();
});
