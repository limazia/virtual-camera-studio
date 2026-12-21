import type { IceCandidate } from '../messaging/consumer-protocol';

export const fromCandidate = (candidate: RTCIceCandidate): IceCandidate => ({
  candidate: candidate.candidate,
  sdpMid: candidate.sdpMid,
  sdpMLineIndex: candidate.sdpMLineIndex,
  usernameFragment: candidate.usernameFragment,
});

const LOOPBACK = ['127.0.0.1', '::1'];
const HIDDEN_NAME = /^[0-9a-f-]+\.local$/i;

/** Addresses that are never routed over the internet: private, shared, link-local, loopback. */
function isPrivateAddress(address: string): boolean {
  if (/^(fe[89ab][0-9a-f]|f[cd][0-9a-f]{2}):[0-9a-f:]+$/i.test(address) || address === '::1') {
    return true;
  }
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(address)) return false;
  const [a = 0, b = 0] = address.split('.').map(Number);
  return (
    a === 10 ||
    a === 127 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

/**
 * Both ends always run on this computer. Without camera permission Chrome hides local addresses
 * behind `.local` names whose resolution depends on the network, so loopback is offered as well.
 */
export function candidateRoutes(candidate: IceCandidate): RTCIceCandidateInit[] {
  const fields = candidate.candidate.split(' ');
  const address = fields[4] ?? '';
  if (fields[7] !== 'host') return [];
  const hidden = HIDDEN_NAME.test(address);
  if (!hidden && !isPrivateAddress(address)) return [];
  const addresses = hidden ? [...LOOPBACK, address] : [address];
  return addresses.map((route) => ({
    candidate: fields.with(4, route).join(' '),
    sdpMid: candidate.sdpMid ?? null,
    sdpMLineIndex: candidate.sdpMLineIndex ?? null,
    usernameFragment: candidate.usernameFragment ?? null,
  }));
}

/** Leaves separate candidate messages, which are filtered, as the only source of addresses. */
export const withoutCandidates = (sdp: string): string =>
  sdp.replace(/^a=(?:remote-)?candidates?:.*(?:\r?\n|$)/gm, '');
