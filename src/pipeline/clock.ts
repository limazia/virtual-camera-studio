export interface Tick {
  index: number;
  delayMs: number;
  /** Ticks that were already over when the previous frame finished. */
  skipped: number;
}

/** Anchors every tick to the start time so timer jitter never accumulates. */
export function nextTick(startMs: number, index: number, fps: number, nowMs: number): Tick {
  const interval = 1000 / fps;
  const due = Math.ceil((nowMs - startMs) / interval - 1e-6);
  const next = Math.max(index + 1, due);
  return {
    index: next,
    delayMs: Math.max(0, startMs + next * interval - nowMs),
    skipped: next - index - 1,
  };
}
