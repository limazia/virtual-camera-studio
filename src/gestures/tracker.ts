import type { Effect, Gesture, GestureSettings } from '../shared/gestures';
import type { TrackingAdapter, TrackingEngine } from '../tracking/contract';
import { Effects } from './effects';
import { GestureFilter, type Signal } from './filter';
import type { RecogniserAnswer, RecogniserRequest, Sighting } from './protocol';
import RecogniserWorker from './recogniser.worker?worker';

const SHAPES: Partial<Record<string, Gesture>> = {
  Victory: 'peace',
  Thumb_Up: 'thumbs-up',
  Open_Palm: 'open-hand',
};

interface Waiting<T> {
  resolve(value: T): void;
  reject(error: Error): void;
}

/** Recognises gestures in a worker of its own and draws the effects they start. */
export class GestureTracker implements TrackingAdapter<Sighting>, TrackingEngine<Sighting> {
  readonly id = 'gestures';
  readonly sync = 'latest';
  readonly engine = this;
  private readonly filter = new GestureFilter();
  private worker: Worker | undefined;
  private effects: Effects | undefined;
  private loading: Waiting<void> | undefined;
  private seeing: Waiting<Sighting | null> | undefined;

  constructor(
    public settings: GestureSettings,
    private readonly onReady: () => void,
    private readonly onGesture: (gesture: Gesture) => void,
  ) {}

  async init(): Promise<void> {
    const effects = new Effects();
    this.effects = effects;
    const worker = new RecogniserWorker();
    this.worker = worker;
    worker.onmessage = ({ data }: MessageEvent<RecogniserAnswer>) => this.receive(data);
    worker.onerror = (event) => this.fail(new Error(event.message));
    const loaded = new Promise<void>((resolve, reject) => {
      this.loading = { resolve, reject };
    });
    await Promise.all([loaded, effects.prepare()]);
    this.onReady();
  }

  async process(frame: VideoFrame, timestampUs: number): Promise<Sighting | null> {
    const { worker, effects } = this;
    if (!worker || !effects) return null;
    const answer = new Promise<Sighting | null>((resolve, reject) => {
      this.seeing = { resolve, reject };
    });
    const copy = frame.clone();
    const request: RecogniserRequest = { frame: copy, mask: effects.needsPerson };
    worker.postMessage(request, [copy]);
    const sighting = await answer;
    if (sighting) this.react(sighting, timestampUs / 1000);
    return sighting;
  }

  /** What a gesture does, whether it was made or is being tried from the interface. */
  perform(gesture: Gesture): void {
    if (!this.effects) return;
    start(this.effects, this.settings.reactions[gesture].effect);
    this.onGesture(gesture);
  }

  draw(ctx: OffscreenCanvasRenderingContext2D, frame: VideoFrame, { mask }: Sighting): void {
    this.effects?.draw(ctx, mask, frame.timestamp / 1000);
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = undefined;
    this.effects?.dispose();
    this.effects = undefined;
    // Whoever waits for an answer still has a frame to close.
    this.seeing?.resolve(null);
  }

  private react({ hands }: Sighting, nowMs: number): void {
    const signals = hands.flatMap(({ shape, score }): Signal[] => {
      const gesture = SHAPES[shape];
      return gesture ? [{ gesture, confidence: score }] : [];
    });
    for (const gesture of this.filter.update(signals, nowMs)) {
      if (this.settings.reactions[gesture].enabled) this.perform(gesture);
    }
  }

  private receive(answer: RecogniserAnswer): void {
    if (answer.type === 'ready') this.loading?.resolve();
    else if (answer.type === 'sighting') this.seeing?.resolve(answer.sighting);
    else this.fail(new Error(answer.message));
  }

  private fail(error: Error): void {
    this.loading?.reject(error);
    this.seeing?.reject(error);
  }
}

function start(effects: Effects, effect: Effect): void {
  if (effect === 'clear') effects.clear();
  else if (effect !== 'none') effects.start(effect);
}
