import type { ConsumerChannel, RequestedSize } from '../messaging/consumer-protocol';
import { DEFAULT_OUTPUT, type OutputSettings } from '../shared/constants';
import { StudioError } from '../shared/errors';
import type { CameraSession } from '../virtual-camera/track';
import { candidateRoutes, fromCandidate, withoutCandidates } from './candidate';

const CONNECT_TIMEOUT_MS = 8000;

interface ReceiveOptions {
  PeerConnection?: typeof RTCPeerConnection;
  /** The link worked and is now gone for good. The track stays, without new pictures. */
  onLost?: () => void;
}

/** Consumer end of the local WebRTC link. Resolves once pictures are arriving. */
export function receiveCamera(
  channel: ConsumerChannel,
  requested: RequestedSize,
  { PeerConnection = RTCPeerConnection, onLost }: ReceiveOptions = {},
): Promise<CameraSession> {
  return new Promise((resolve, reject) => {
    const peer = new PeerConnection();
    let output: OutputSettings = DEFAULT_OUTPUT;
    let settled = false;
    let over = false;

    const release = () => {
      over = true;
      channel.send({ type: 'close' });
      channel.close();
      peer.close();
    };
    const fail = (error: StudioError) => {
      if (settled) {
        if (!over) onLost?.();
        over = true;
        return;
      }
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
          output: () => output,
          resize: (size) => channel.send({ type: 'resize', size }),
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
            await peer.setRemoteDescription({ type: 'offer', sdp: withoutCandidates(event.sdp) });
            await peer.setLocalDescription();
            channel.send({ type: 'answer', sdp: peer.localDescription?.sdp ?? '' });
          }
        })
        .catch((cause) => fail(new StudioError('connection-failed', { cause })));
    });
    channel.send({ type: 'open', size: requested });
  });
}
