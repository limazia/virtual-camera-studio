import { nextTick } from './clock';
import { drawStandby, drawTestPattern } from './scenes';
import { FrameSink } from './sink';
import type { PipelineMessage, PipelineReport, PipelineState } from './worker-protocol';

/** The standby picture never changes, so a few frames per second keep the stream alive. */
const STANDBY_FPS = 5;

let state: PipelineState;
let preview: FrameSink;
let program: FrameSink;
let timer: ReturnType<typeof setTimeout> | undefined;

const canvas = new OffscreenCanvas(1, 1);
const ctx = canvas.getContext('2d', { alpha: false }) as OffscreenCanvasRenderingContext2D;

let startMs = 0;
let index = 0;
let skipped = 0;
let window = { sinceMs: 0, frames: 0, busyMs: 0 };

const capture = (nowMs: number) => new VideoFrame(canvas, { timestamp: Math.round(nowMs * 1000) });

function render(nowMs: number): void {
  const programShowsSource = state.programActive && state.running;
  if (state.previewActive || programShowsSource) {
    drawTestPattern(ctx, index, new Date());
    const frame = capture(nowMs);
    if (programShowsSource) program.offer(frame.clone());
    preview.offer(frame);
  }
  const standbyEvery = Math.round(state.output.frameRate / STANDBY_FPS);
  if (state.programActive && !state.running && index % standbyEvery === 0) {
    drawStandby(ctx);
    program.offer(capture(nowMs));
  }
}

function report(nowMs: number): void {
  const elapsed = nowMs - window.sinceMs;
  if (elapsed < 1000) return;
  postMessage({
    frameRate: Math.round((window.frames * 10_000) / elapsed) / 10,
    processingMs: Math.round((window.busyMs / Math.max(1, window.frames)) * 10) / 10,
    dropped: skipped + preview.dropped + program.dropped,
  } satisfies PipelineReport);
  window = { sinceMs: nowMs, frames: 0, busyMs: 0 };
}

function tick(): void {
  const begin = performance.now();
  render(begin);
  const end = performance.now();
  window.frames++;
  window.busyMs += end - begin;
  report(end);
  const next = nextTick(startMs, index, state.output.frameRate, performance.now());
  index = next.index;
  skipped += next.skipped;
  timer = setTimeout(tick, next.delayMs);
}

function apply(next: PipelineState): void {
  state = next;
  canvas.width = state.output.width;
  canvas.height = state.output.height;
  preview.active = state.previewActive;
  program.active = state.programActive;
  clearTimeout(timer);
  timer = undefined;
  if (!state.previewActive && !state.programActive) return;
  startMs = performance.now();
  index = 0;
  window = { sinceMs: startMs, frames: 0, busyMs: 0 };
  tick();
}

self.onmessage = ({ data }: MessageEvent<PipelineMessage>) => {
  if (data.type === 'init') {
    preview = new FrameSink(data.preview.getWriter());
    program = new FrameSink(data.program.getWriter());
  }
  apply(data.state);
};
