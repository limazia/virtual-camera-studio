import type { TrackingAdapter } from './contract';

type Context = OffscreenCanvasRenderingContext2D;

/** Runs a tracker between processing and output. A failing tracker never stops the video. */
export class TrackingStage<T> {
  dropped = 0;
  private ready = false;
  private busy = false;
  private latest: T | null = null;
  private readonly life = new AbortController();

  constructor(
    private readonly adapter: TrackingAdapter<T>,
    private readonly onError: (error: unknown) => void,
  ) {
    adapter.engine
      .init(this.life.signal)
      .then(() => {
        this.ready = true;
      })
      .catch((error) => {
        if (!this.life.signal.aborted) onError(error);
      });
  }

  /**
   * Takes ownership of the frame, which matches what the canvas shows now.
   * Calls `emit` once the canvas is ready to be sent, or not at all when the frame is dropped.
   */
  run(ctx: Context, frame: VideoFrame, emit: () => void): void {
    if (!this.ready) {
      frame.close();
      emit();
    } else if (this.adapter.sync === 'latest') this.runLatest(ctx, frame, emit);
    else this.runAligned(ctx, frame, emit);
  }

  dispose(): void {
    this.life.abort();
    this.adapter.engine.dispose();
  }

  private runLatest(ctx: Context, frame: VideoFrame, emit: () => void): void {
    if (this.latest !== null) this.draw(ctx, frame, this.latest);
    emit();
    if (this.busy) {
      frame.close();
      return;
    }
    void this.process(frame).then((result) => {
      frame.close();
      this.latest = result;
    });
  }

  private runAligned(ctx: Context, frame: VideoFrame, emit: () => void): void {
    if (this.busy) {
      this.dropped++;
      frame.close();
      return;
    }
    void this.process(frame).then((result) => {
      if (!this.life.signal.aborted) {
        ctx.drawImage(frame, 0, 0);
        if (result !== null) this.draw(ctx, frame, result);
        emit();
      }
      frame.close();
    });
  }

  private async process(frame: VideoFrame): Promise<T | null> {
    this.busy = true;
    try {
      return await this.adapter.engine.process(frame, frame.timestamp);
    } catch (error) {
      this.onError(error);
      return null;
    } finally {
      this.busy = false;
    }
  }

  private draw(ctx: Context, frame: VideoFrame, result: T): void {
    ctx.save();
    try {
      this.adapter.draw(ctx, frame, result);
    } catch (error) {
      this.onError(error);
    } finally {
      ctx.restore();
    }
  }
}
