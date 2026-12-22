import type { Sighting } from '../gestures/protocol';
import { GestureTracker } from '../gestures/tracker';
import type { GestureStatus } from '../shared/gestures';
import { TrackingStage } from '../tracking/stage';
import { nextTick } from './clock';
import { drawSource } from './compositor';
import type { Size } from './geometry';
import { OverlayPictures } from './overlay-pictures';
import { drawOverlays } from './overlays';
import { drawCard } from './scenes';
import { FrameSink } from './sink';
import type {
  Picture,
  PipelineMessage,
  PipelineReport,
  PipelineState,
  StillPicture,
} from './worker-protocol';

/** The standby picture never changes, so a few frames per second keep the stream alive. */
const STANDBY_FPS = 5;

let state: PipelineState;
let preview: FrameSink;
let program: FrameSink;
let timer: ReturnType<typeof setTimeout> | undefined;

const canvas = new OffscreenCanvas(1, 1);
const ctx = canvas.getContext('2d', { alpha: false }) as OffscreenCanvasRenderingContext2D;

interface Gestures {
  tracker: GestureTracker;
  /** Null after a failure. */
  stage: TrackingStage<Sighting> | null;
}
let gestures: Gestures | null = null;

const overlayPictures = new OverlayPictures();

let startMs = 0;
let index = 0;
let skipped = 0;
let window = { sinceMs: 0, frames: 0, busyMs: 0, dropped: 0 };

/** Newest frame of a moving source, or the picture that takes its place. */
let latest: VideoFrame | undefined;
let still: StillPicture | { kind: 'card'; text: string } = {
  kind: 'card',
  text: 'Escolha uma fonte',
};
let reader: ReadableStreamDefaultReader<VideoFrame> | undefined;

const capture = (nowMs: number) => new VideoFrame(canvas, { timestamp: Math.round(nowMs * 1000) });

function keep(frame: VideoFrame | undefined): void {
  latest?.close();
  latest = frame;
}

function forgetStill(): void {
  if (still.kind === 'image') still.bitmap.close();
}

async function show(next: Picture): Promise<void> {
  void reader?.cancel().catch(() => {});
  reader = undefined;
  if (next.kind !== 'frames') {
    keep(undefined);
    forgetStill();
    still = next;
    return;
  }
  const current = next.frames.getReader();
  reader = current;
  for (;;) {
    const { done, value } = await current.read();
    if (done) return;
    if (reader !== current) return value.close();
    keep(value);
  }
}

function emitSource(nowMs: number): void {
  const frame = capture(nowMs);
  if (state.programActive && state.running) program.offer(frame.clone());
  preview.offer(frame);
}

/** Overlays go on last, so a tracker only ever sees the source. */
function emitComposed(nowMs: number): void {
  drawOverlays(ctx, state.overlays, (id) => overlayPictures.at(id, nowMs));
  emitSource(nowMs);
}

let reportedSize: Size | null = null;

function reportSize(): void {
  const size = latest
    ? { width: latest.displayWidth, height: latest.displayHeight }
    : still.kind === 'image'
      ? { width: still.bitmap.width, height: still.bitmap.height }
      : null;
  if (size?.width === reportedSize?.width && size?.height === reportedSize?.height) return;
  reportedSize = size;
  postMessage({ type: 'source-size', size } satisfies PipelineReport);
}

function render(nowMs: number): void {
  if (state.previewActive || (state.programActive && state.running)) {
    if (!latest && still.kind === 'card') {
      drawCard(ctx, still.text);
      emitSource(nowMs);
    } else {
      drawSource(ctx, latest ?? (still as StillPicture), state.look, index);
      const stage = gestures?.stage;
      if (stage) stage.run(ctx, capture(nowMs), () => emitComposed(nowMs));
      else emitComposed(nowMs);
    }
  }
  const standbyEvery = Math.round(state.output.frameRate / STANDBY_FPS);
  if (state.programActive && !state.running && index % standbyEvery === 0) {
    drawCard(ctx, 'Câmera parada');
    program.offer(capture(nowMs));
  }
}

const totalDropped = () => skipped + preview.dropped + program.dropped;

function report(nowMs: number): void {
  const elapsed = nowMs - window.sinceMs;
  if (elapsed < 1000) return;
  const dropped = totalDropped();
  const stats = {
    frameRate: Math.round((window.frames * 10_000) / elapsed) / 10,
    processingMs: Math.round((window.busyMs / Math.max(1, window.frames)) * 10) / 10,
    dropped: dropped - window.dropped,
  };
  postMessage({ type: 'stats', stats } satisfies PipelineReport);
  window = { sinceMs: nowMs, frames: 0, busyMs: 0, dropped };
}

function tick(): void {
  const begin = performance.now();
  render(begin);
  reportSize();
  const end = performance.now();
  window.frames++;
  window.busyMs += end - begin;
  report(end);
  const next = nextTick(startMs, index, state.output.frameRate, performance.now());
  index = next.index;
  skipped += next.skipped;
  timer = setTimeout(tick, next.delayMs);
}

const reportGestures = (status: GestureStatus) =>
  postMessage({ type: 'gesture-status', status } satisfies PipelineReport);

/** Loads the models when a picture first needs them, and keeps them until gestures are off. */
function trackGestures(needed: boolean): void {
  const settings = state.gestures;
  if (!settings) {
    if (!gestures) return;
    gestures.stage?.dispose();
    gestures = null;
    reportGestures('off');
  } else if (gestures) gestures.tracker.settings = settings;
  else if (needed) {
    const tracker = new GestureTracker(
      settings,
      () => {
        if (gestures === current) reportGestures('ready');
      },
      (gesture) => postMessage({ type: 'gesture', gesture } satisfies PipelineReport),
    );
    const stage = new TrackingStage(tracker, (error) => {
      if (gestures !== current || !current.stage) return;
      console.error('Gestures failed', error);
      // The video goes on without them. Turning them off and on tries again.
      current.stage = null;
      stage.dispose();
      reportGestures('failed');
    });
    const current: Gestures = { tracker, stage };
    gestures = current;
    reportGestures('loading');
  }
}

function apply(next: PipelineState): void {
  const { width, height, frameRate } = next.output;
  const rateChanged = state?.output.frameRate !== frameRate;
  state = next;
  overlayPictures.keep(next.overlays.map(({ id }) => id));
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  preview.active = state.previewActive;
  program.active = state.programActive;
  const needed = state.previewActive || state.programActive;
  trackGestures(state.previewActive || (state.programActive && state.running));
  // Moving a slider must not disturb a clock that is already right.
  if (needed && timer !== undefined && !rateChanged) return;
  clearTimeout(timer);
  timer = undefined;
  if (!needed) return;
  startMs = performance.now();
  index = 0;
  window = { sinceMs: startMs, frames: 0, busyMs: 0, dropped: totalDropped() };
  tick();
}

self.onmessage = ({ data }: MessageEvent<PipelineMessage>) => {
  if (data.type === 'picture') {
    void show(data.picture).catch(() => {});
    return;
  }
  if (data.type === 'overlay-file') {
    void overlayPictures.load(data.id, data.file);
    return;
  }
  if (data.type === 'try-gesture') {
    gestures?.tracker.perform(data.gesture);
    return;
  }
  if (data.type === 'init') {
    preview = new FrameSink(data.preview.getWriter());
    program = new FrameSink(data.program.getWriter());
  }
  apply(data.state);
};
