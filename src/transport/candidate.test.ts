import { describe, expect, it } from 'vitest';
import { candidateRoutes } from './candidate';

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
});
