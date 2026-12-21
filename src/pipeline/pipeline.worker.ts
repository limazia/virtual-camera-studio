import { nextTick } from './clock';
import { coverRect } from './geometry';
import { drawCard, drawTestPattern } from './scenes';
import { FrameSink } from './sink';
import type { Picture, PipelineMessage, PipelineReport, PipelineState } from './worker-protocol';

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

let picture: Exclude<Picture, { kind: 'frames' }> | { kind: 'frames' } = {
  kind: 'card',
  text: 'Escolha uma fonte',
};
let latest: VideoFrame | undefined;
let reader: ReadableStreamDefaultReader<VideoFrame> | undefined;

function drawPicture(): void {
  if (picture.kind === 'pattern') drawTestPattern(ctx, index, new Date());
  else if (picture.kind === 'card') drawCard(ctx, picture.text);
  else if (latest) {
    const { width, height } = canvas;
    const rect = coverRect(latest.displayWidth, latest.displayHeight, width, height);
    ctx.drawImage(latest, rect.x, rect.y, rect.width, rect.height);
  }
}

function keep(frame: VideoFrame | undefined): void {
  latest?.close();
  latest = frame;
}

async function show(next: Picture): Promise<void> {
  void reader?.cancel().catch(() => {});
  reader = undefined;
  if (next.kind !== 'frames') {
    keep(undefined);
    picture = next;
    return;
  }
  const current = next.frames.getReader();
  reader = current;
  for (;;) {
    const { done, value } = await current.read();
    if (done) return;
    if (reader !== current) return value.close();
    keep(value);
    picture = { kind: 'frames' };
  }
}

function render(nowMs: number): void {
  const programShowsSource = state.programActive && state.running;
  if (state.previewActive || programShowsSource) {
    drawPicture();
    const frame = capture(nowMs);
    if (programShowsSource) program.offer(frame.clone());
    preview.offer(frame);
  }
  const standbyEvery = Math.round(state.output.frameRate / STANDBY_FPS);
  if (state.programActive && !state.running && index % standbyEvery === 0) {
    drawCard(ctx, 'Câmera parada');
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
  if (data.type === 'picture') {
    void show(data.picture).catch(() => {});
    return;
  }
  if (data.type === 'init') {
    preview = new FrameSink(data.preview.getWriter());
    program = new FrameSink(data.program.getWriter());
  }
  apply(data.state);
};
