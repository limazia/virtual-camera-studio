import type { IceCandidate } from '../messaging/consumer-protocol';

export const fromCandidate = (candidate: RTCIceCandidate): IceCandidate => ({
  candidate: candidate.candidate,
  sdpMid: candidate.sdpMid,
  sdpMLineIndex: candidate.sdpMLineIndex,
  usernameFragment: candidate.usernameFragment,
});

const LOOPBACK = ['127.0.0.1', '::1'];

/**
 * Both ends always run on this computer. Without camera permission Chrome hides local addresses
 * behind `.local` names whose resolution depends on the network, so loopback is offered as well.
 */
export function candidateRoutes(candidate: IceCandidate): RTCIceCandidateInit[] {
  const fields = candidate.candidate.split(' ');
  const address = fields[4];
  if (address === undefined || fields[7] !== 'host') return [];
  const addresses = address.endsWith('.local') ? [...LOOPBACK, address] : [address];
  return addresses.map((route) => ({
    candidate: fields.with(4, route).join(' '),
    sdpMid: candidate.sdpMid ?? null,
    sdpMLineIndex: candidate.sdpMLineIndex ?? null,
    usernameFragment: candidate.usernameFragment ?? null,
  }));
}
