export interface FrameWriter {
  write(frame: VideoFrame): Promise<void>;
}

/** Takes ownership of frames. Keeps at most one in flight, so delay cannot build up. */
export class FrameSink {
  active = false;
  dropped = 0;
  private pending = false;

  constructor(private readonly writer: FrameWriter) {}

  offer(frame: VideoFrame): boolean {
    if (!this.active || this.pending) {
      if (this.active) this.dropped++;
      frame.close();
      return false;
    }
    this.pending = true;
    this.writer
      .write(frame)
      .catch(() => frame.close())
      .finally(() => {
        this.pending = false;
      });
    return true;
  }
}
