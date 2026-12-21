import { describe, expect, it, vi } from 'vitest';
import type { TrackingAdapter } from './contract';
import { TrackingStage } from './stage';

const flush = () => new Promise((resolve) => setTimeout(resolve));
const makeFrame = (timestamp: number) =>
  ({ timestamp, close: vi.fn() }) as unknown as VideoFrame & { close: ReturnType<typeof vi.fn> };
const makeContext = () =>
  ({
    save: vi.fn(),
    restore: vi.fn(),
    drawImage: vi.fn(),
  }) as unknown as OffscreenCanvasRenderingContext2D;

async function setup(sync: 'latest' | 'aligned') {
  const answers: ((value: number | null) => void)[] = [];
  const process = vi.fn(
    (_frame: VideoFrame, _timestampUs: number) =>
      new Promise<number | null>((resolve) => answers.push(resolve)),
  );
  const adapter = {
    engine: { id: 'fake', init: async () => {}, process, dispose: vi.fn() },
    sync,
    draw: vi.fn(),
  } satisfies TrackingAdapter<number>;
  const onError = vi.fn();
  const stage = new TrackingStage(adapter, onError);
  await flush();
  return { answers, process, adapter, onError, stage, ctx: makeContext(), emit: vi.fn() };
}

describe('TrackingStage', () => {
  it('latest: a slow tracker never holds a frame back', async () => {
    const { stage, ctx, emit, adapter, answers, process } = await setup('latest');
    const frames = [1, 2, 3].map(makeFrame);
    for (const frame of frames) stage.run(ctx, frame, emit);
    expect(emit).toHaveBeenCalledTimes(3);
    expect(process).toHaveBeenCalledOnce();
    expect(adapter.draw).not.toHaveBeenCalled();
    answers[0]?.(42);
    await flush();
    for (const frame of frames) expect(frame.close).toHaveBeenCalledOnce();
    const next = makeFrame(4);
    stage.run(ctx, next, emit);
    expect(adapter.draw).toHaveBeenCalledWith(ctx, next, 42);
  });

  it('aligned: draws each result on its own frame and drops the ones in between', async () => {
    const { stage, ctx, emit, adapter, answers } = await setup('aligned');
    const [first, second] = [makeFrame(1), makeFrame(2)];
    stage.run(ctx, first, emit);
    stage.run(ctx, second, emit);
    expect(emit).not.toHaveBeenCalled();
    expect(stage.dropped).toBe(1);
    answers[0]?.(7);
    await flush();
    expect(ctx.drawImage).toHaveBeenCalledWith(first, 0, 0);
    expect(adapter.draw).toHaveBeenCalledWith(ctx, first, 7);
    expect(emit).toHaveBeenCalledOnce();
    expect(first.close).toHaveBeenCalledOnce();
    expect(second.close).toHaveBeenCalledOnce();
  });

  it.each(['latest', 'aligned'] as const)('%s: keeps the video going on errors', async (sync) => {
    const { stage, ctx, emit, process, onError } = await setup(sync);
    process.mockRejectedValueOnce(new Error('model failed'));
    const frame = makeFrame(1);
    stage.run(ctx, frame, emit);
    await flush();
    expect(emit).toHaveBeenCalledOnce();
    expect(onError).toHaveBeenCalledOnce();
    expect(frame.close).toHaveBeenCalledOnce();
  });

  it('ignores a result that arrives after disposal', async () => {
    const { stage, ctx, emit, answers, adapter } = await setup('aligned');
    const frame = makeFrame(1);
    stage.run(ctx, frame, emit);
    stage.dispose();
    answers[0]?.(1);
    await flush();
    expect(emit).not.toHaveBeenCalled();
    expect(frame.close).toHaveBeenCalledOnce();
    expect(adapter.engine.dispose).toHaveBeenCalledOnce();
  });
});
