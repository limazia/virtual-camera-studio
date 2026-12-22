export interface AnimationFrame {
  /** Microseconds, as in `VideoFrame`. */
  duration: number | null;
  close(): void;
}

const DEFAULT_FRAME_MS = 100;
/** Falling further behind than this means nobody was watching, so the animation just resumes. */
const MAX_LATE_MS = 500;

/** Plays a picture in a loop, holding one decoded frame at a time. */
export class Animation<T extends AnimationFrame> {
  private frame: T | undefined;
  private index = 0;
  private dueMs = 0;
  private busy = false;
  private closed = false;

  constructor(
    private readonly decode: (index: number) => Promise<T>,
    private readonly count: number,
    private readonly onError: (error: unknown) => void,
  ) {}

  /** The frame to show now. It stays owned by the animation. */
  at(nowMs: number): T | undefined {
    if (!this.busy && !this.closed && nowMs >= this.dueMs) void this.advance(nowMs);
    return this.frame;
  }

  close(): void {
    this.closed = true;
    this.frame?.close();
    this.frame = undefined;
  }

  private async advance(nowMs: number): Promise<void> {
    this.busy = true;
    try {
      const next = await this.decode(this.index);
      if (this.closed) return next.close();
      this.frame?.close();
      this.frame = next;
      this.index = (this.index + 1) % this.count;
      // Counting from when the frame was due, not from now, keeps the real speed.
      const from = nowMs - this.dueMs > MAX_LATE_MS ? nowMs : this.dueMs;
      this.dueMs = from + (next.duration ? next.duration / 1000 : DEFAULT_FRAME_MS);
    } catch (error) {
      this.dueMs = Number.POSITIVE_INFINITY;
      if (!this.closed) this.onError(error);
    } finally {
      this.busy = false;
    }
  }
}
