import { FilesetResolver, GestureRecognizer, ImageSegmenter } from '@mediapipe/tasks-vision';
import { hasGraphicsCard } from './graphics';
import type { Mask, RecogniserAnswer, RecogniserRequest } from './protocol';

/** Everything comes from the extension's own package. */
const FOLDER = `${location.origin}/gestures`;
/** The mask comes back in the size of the picture given, and a small one is enough. */
const MASK_WIDTH = 256;

const post = (answer: RecogniserAnswer, transfer: Transferable[] = []) =>
  self.postMessage(answer, { transfer });

async function load() {
  const files = await FilesetResolver.forVisionTasks(FOLDER, true);
  // The library uses up the loaded module, and a browser runs each module address only once.
  const fresh = (name: string) => ({
    ...files,
    wasmLoaderPath: `${files.wasmLoaderPath}?${name}`,
  });
  const delegate = hasGraphicsCard() ? ('GPU' as const) : ('CPU' as const);
  const options = (model: string) => ({
    baseOptions: { modelAssetPath: `${FOLDER}/${model}`, delegate },
    canvas: new OffscreenCanvas(1, 1),
    runningMode: 'VIDEO' as const,
  });
  const recogniser = await GestureRecognizer.createFromOptions(fresh('hands'), {
    ...options('gesture_recognizer.task'),
    numHands: 2,
  });
  const segmenter = await ImageSegmenter.createFromOptions(fresh('person'), {
    ...options('selfie_segmenter.tflite'),
    outputCategoryMask: false,
    outputConfidenceMasks: true,
  });
  return { recogniser, segmenter };
}

const small = new OffscreenCanvas(MASK_WIDTH, 144);
const smallCtx = small.getContext('2d') as OffscreenCanvasRenderingContext2D;

function findPerson(segmenter: ImageSegmenter, frame: VideoFrame, timeMs: number): Mask | null {
  const height = Math.round((MASK_WIDTH * frame.displayHeight) / frame.displayWidth);
  if (small.height !== height) small.height = height;
  smallCtx.drawImage(frame, 0, 0, MASK_WIDTH, height);
  const result = segmenter.segmentForVideo(small, timeMs);
  try {
    const mask = result.confidenceMasks?.[0];
    if (!mask) return null;
    return { data: mask.getAsUint8Array().slice(), width: mask.width, height: mask.height };
  } finally {
    result.close();
  }
}

const loading = load().then((models) => {
  // The first picture compiles the models, which takes seconds. Nobody is waiting for it here.
  const blank = new OffscreenCanvas(MASK_WIDTH, 144);
  blank.getContext('2d')?.fillRect(0, 0, blank.width, blank.height);
  models.recogniser.recognizeForVideo(blank, 0);
  models.segmenter.segmentForVideo(blank, 0).close();
  post({ type: 'ready' });
  return models;
});

const fail = (error: unknown) => post({ type: 'failed', message: String(error) });
loading.catch(fail);

self.onmessage = async ({ data: { frame, mask } }: MessageEvent<RecogniserRequest>) => {
  try {
    const { recogniser, segmenter } = await loading;
    const timeMs = frame.timestamp / 1000;
    const { gestures } = recogniser.recognizeForVideo(frame, timeMs);
    const hands = gestures.flatMap(([best]) =>
      best ? [{ shape: best.categoryName, score: best.score }] : [],
    );
    const person = mask ? findPerson(segmenter, frame, timeMs) : null;
    post(
      { type: 'sighting', sighting: { hands, mask: person } },
      person ? [person.data.buffer] : [],
    );
  } catch (error) {
    fail(error);
  } finally {
    frame.close();
  }
};
