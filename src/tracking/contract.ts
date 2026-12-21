/** Finds something in a frame: landmarks, a mask, boxes. */
export interface TrackingEngine<T> {
  readonly id: string;
  init(signal: AbortSignal): Promise<void>;
  /** Must not close or keep the frame. */
  process(frame: VideoFrame, timestampUs: number): Promise<T | null>;
  dispose(): void;
}

export interface TrackingAdapter<T = unknown> {
  engine: TrackingEngine<T>;
  /**
   * latest: never delays the output; the newest result is drawn on the current frame.
   * aligned: each frame waits for its own result, which costs delay and may cost frames.
   */
  sync: 'latest' | 'aligned';
  draw(ctx: OffscreenCanvasRenderingContext2D, frame: VideoFrame, result: T): void;
}
