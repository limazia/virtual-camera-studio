import type { ConsumerChannel, RequestedSize } from '../messaging/consumer-protocol';
import { DEFAULT_OUTPUT, type OutputSettings } from '../shared/constants';
import { StudioError } from '../shared/errors';
import { negotiateOutput } from '../virtual-camera/negotiate';
import type { CameraSession } from '../virtual-camera/track';
import { candidateRoutes, fromCandidate } from './candidate';

const CONNECT_TIMEOUT_MS = 8000;

/** Consumer end of the local WebRTC link. Resolves once pictures are arriving. */
export function receiveCamera(
  channel: ConsumerChannel,
  requested: RequestedSize,
  PeerConnection: typeof RTCPeerConnection = RTCPeerConnection,
): Promise<CameraSession> {
  return new Promise((resolve, reject) => {
    const peer = new PeerConnection();
    let output: OutputSettings = DEFAULT_OUTPUT;
    let size = requested;
    let settled = false;

    const release = () => {
      channel.send({ type: 'close' });
      channel.close();
      peer.close();
    };
    const fail = (error: StudioError) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      release();
      reject(error);
    };
    const timeout = setTimeout(
      () => fail(new StudioError('connection-failed')),
      CONNECT_TIMEOUT_MS,
    );

    peer.onicecandidate = ({ candidate }) => {
      if (candidate) channel.send({ type: 'candidate', candidate: fromCandidate(candidate) });
    };
    peer.ontrack = ({ track, receiver }) => {
      receiver.jitterBufferTarget = 0;
      const ready = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        resolve({
          track,
          settings: () => {
            const { scaleDownBy: _, ...settings } = negotiateOutput(output, size);
            return settings;
          },
          resize: (next) => {
            size = next;
            channel.send({ type: 'resize', size });
          },
          release,
        });
      };
      if (track.muted) track.addEventListener('unmute', ready, { once: true });
      else ready();
    };

    // Signalling must be applied in order.
    let queue = Promise.resolve();
    channel.onEvent((event) => {
      queue = queue
        .then(async () => {
          if (event.type === 'error') fail(new StudioError(event.code));
          if (event.type === 'output') output = event.output;
          if (event.type === 'candidate') {
            for (const route of candidateRoutes(event.candidate)) await peer.addIceCandidate(route);
          }
          if (event.type === 'offer') {
            output = event.output;
            await peer.setRemoteDescription({ type: 'offer', sdp: event.sdp });
            await peer.setLocalDescription();
            channel.send({ type: 'answer', sdp: peer.localDescription?.sdp ?? '' });
          }
        })
        .catch((cause) => fail(new StudioError('connection-failed', { cause })));
    });
    channel.send({ type: 'open', size });
  });
}
