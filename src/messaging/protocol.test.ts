import { describe, expect, it } from 'vitest';
import { negotiateOutput } from '../virtual-camera/negotiate';
import { consumerRequestSchema } from './consumer-protocol';
import { studioCommandSchema } from './studio-protocol';

const ok = (value: unknown) => consumerRequestSchema.safeParse(value).success;

describe('consumer requests', () => {
  it('accepts the messages a page may send', () => {
    expect(ok({ type: 'open', size: { width: 1280, height: 720, frameRate: 30 } })).toBe(true);
    expect(ok({ type: 'open', size: {} })).toBe(true);
    expect(ok({ type: 'answer', sdp: 'v=0' })).toBe(true);
    expect(ok({ type: 'candidate', candidate: { candidate: 'x', sdpMid: '0' } })).toBe(true);
    expect(ok({ type: 'candidate', candidate: { candidate: 'x', usernameFragment: null } })).toBe(
      true,
    );
    expect(ok({ type: 'resize', size: { height: 360 } })).toBe(true);
  });

  it.each([
    [null],
    ['open'],
    [{ type: 'start' }],
    [{ type: 'answer', sdp: 'x'.repeat(64 * 1024 + 1) }],
    [{ type: 'open', size: { width: Number.POSITIVE_INFINITY } }],
    [{ type: 'open', size: { width: -1 } }],
    [{ type: 'candidate', candidate: { candidate: 'x'.repeat(5000) } }],
  ])('rejects %j', (value) => {
    expect(ok(value)).toBe(false);
  });

  it('does not let a studio command through as a consumer request', () => {
    expect(studioCommandSchema.safeParse({ type: 'start' }).success).toBe(true);
    expect(ok({ type: 'stop' })).toBe(false);
  });
});

describe('negotiateOutput', () => {
  const hd = { width: 1280, height: 720, frameRate: 30 };

  it('scales down but still covers the requested size', () => {
    expect(negotiateOutput(hd, { width: 640, height: 360, frameRate: 15 })).toEqual({
      width: 640,
      height: 360,
      frameRate: 15,
      scaleDownBy: 2,
    });
    expect(negotiateOutput(hd, { width: 640, height: 480 })).toMatchObject({
      width: 853,
      height: 480,
      scaleDownBy: 1.5,
    });
  });

  it('never exceeds the studio output', () => {
    expect(negotiateOutput(hd, { width: 1920, height: 1080, frameRate: 60 })).toEqual({
      ...hd,
      scaleDownBy: 1,
    });
    expect(negotiateOutput(hd, {})).toEqual({ ...hd, scaleDownBy: 1 });
  });
});
