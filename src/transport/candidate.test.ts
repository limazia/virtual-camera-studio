import { describe, expect, it } from 'vitest';
import { candidateRoutes, withoutCandidates } from './candidate';

const parts = (address: string) =>
  `candidate:1 1 udp 2113937151 ${address} 58528 typ host generation 0 ufrag qybu`;

describe('candidateRoutes', () => {
  it('adds loopback routes for hidden addresses, which need name resolution', () => {
    const routes = candidateRoutes({ candidate: parts('fe82-4f10.local'), sdpMid: '0' });
    expect(routes.map((route) => route.candidate)).toEqual([
      parts('127.0.0.1'),
      parts('::1'),
      parts('fe82-4f10.local'),
    ]);
    expect(routes.every((route) => route.sdpMid === '0')).toBe(true);
  });

  it('keeps visible addresses as they are', () => {
    const routes = candidateRoutes({ candidate: parts('192.168.0.10'), sdpMid: '0' });
    expect(routes.map((route) => route.candidate)).toEqual([parts('192.168.0.10')]);
  });

  it('refuses candidates that lead anywhere but a host address', () => {
    const relay = parts('203.0.113.5').replace('typ host', 'typ relay');
    expect(candidateRoutes({ candidate: relay })).toEqual([]);
  });

  it.each([
    '8.8.8.8',
    '172.32.0.1',
    '2001:db8::1',
    'example.com',
    '192.168.0.10.evil.com',
    '224.0.0.1',
  ])('refuses %s, which cannot be this computer', (address) => {
    expect(candidateRoutes({ candidate: parts(address) })).toEqual([]);
  });

  it.each([
    '10.1.2.3',
    '172.16.0.1',
    '100.64.0.2',
    '169.254.1.1',
    '127.0.0.1',
    'fe80::1',
    'fd00::1',
  ])('accepts the private address %s', (address) => {
    expect(candidateRoutes({ candidate: parts(address) })).toHaveLength(1);
  });
});

it('removes candidates embedded in a session description', () => {
  const sdp = [
    'v=0',
    'a=candidate:1 1 udp 1 8.8.8.8 9 typ host',
    'a=remote-candidates:1 8.8.8.8 9',
    'a=mid:0',
    '',
  ];
  expect(withoutCandidates(sdp.join('\r\n'))).toBe('v=0\r\na=mid:0\r\n');
});
