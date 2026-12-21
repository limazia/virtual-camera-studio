import { describe, expect, it, vi } from 'vitest';
import { nextTick } from './clock';
import { FrameSink } from './sink';

const frame = () => ({ close: vi.fn() }) as unknown as VideoFrame;

describe('nextTick', () => {
  it('schedules against the start time, so delays do not accumulate', () => {
    expect(nextTick(1000, 0, 50, 1004)).toEqual({ index: 1, delayMs: 16, skipped: 0 });
    expect(nextTick(1000, 299, 50, 6999)).toEqual({ index: 300, delayMs: 1, skipped: 0 });
  });

  it('skips and counts the ticks missed by a late frame', () => {
    expect(nextTick(0, 0, 50, 70)).toEqual({ index: 4, delayMs: 10, skipped: 3 });
  });

  it('fires immediately when exactly on the next tick', () => {
    expect(nextTick(0, 0, 50, 20)).toEqual({ index: 1, delayMs: 0, skipped: 0 });
  });
});

describe('FrameSink', () => {
  it('drops, closes and counts a frame offered while the previous one is pending', async () => {
    let release = () => {};
    const write = vi.fn(() => new Promise<void>((resolve) => (release = resolve)));
    const sink = new FrameSink({ write });
    sink.active = true;
    const late = frame();

    expect(sink.offer(frame())).toBe(true);
    expect(sink.offer(late)).toBe(false);
    expect(late.close).toHaveBeenCalledOnce();
    expect(sink.dropped).toBe(1);

    release();
    await vi.waitFor(() => expect(sink.offer(frame())).toBe(true));
  });

  it('closes frames without counting them while inactive', () => {
    const write = vi.fn();
    const sink = new FrameSink({ write });
    const unused = frame();
    expect(sink.offer(unused)).toBe(false);
    expect(unused.close).toHaveBeenCalledOnce();
    expect(sink.dropped).toBe(0);
    expect(write).not.toHaveBeenCalled();
  });

  it('closes the frame and recovers when a write fails', async () => {
    const write = vi.fn().mockRejectedValueOnce(new Error('closed')).mockResolvedValue(undefined);
    const sink = new FrameSink({ write });
    sink.active = true;
    const failed = frame();
    sink.offer(failed);
    await vi.waitFor(() => expect(failed.close).toHaveBeenCalledOnce());
    expect(sink.offer(frame())).toBe(true);
  });
});
