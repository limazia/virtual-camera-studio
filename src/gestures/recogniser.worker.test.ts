import { afterEach, expect, it, vi } from 'vitest';

const card = vi.hoisted(() => ({ present: true }));
vi.mock('./graphics', () => ({ hasGraphicsCard: () => card.present }));

const create = vi.hoisted(() => vi.fn());
vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: { forVisionTasks: async () => ({ wasmLoaderPath: 'loader.js' }) },
  GestureRecognizer: { createFromOptions: create },
  ImageSegmenter: { createFromOptions: create },
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  create.mockReset();
});

it.each([
  [true, 'GPU'],
  [false, 'CPU'],
])('with a graphics card: %s, both models run on the %s', async (present, delegate) => {
  card.present = present;
  create.mockResolvedValue({ recognizeForVideo: vi.fn(), segmentForVideo: () => ({ close() {} }) });
  const postMessage = vi.fn();
  vi.stubGlobal('self', { postMessage });
  vi.stubGlobal('location', { origin: 'chrome-extension://id' });
  vi.stubGlobal(
    'OffscreenCanvas',
    class {
      getContext = () => ({ fillRect() {} });
    },
  );
  await import('./recogniser.worker');
  await vi.waitFor(() =>
    expect(postMessage).toHaveBeenCalledWith({ type: 'ready' }, expect.anything()),
  );
  const delegates = create.mock.calls.map(([, options]) => options.baseOptions.delegate);
  expect(delegates).toEqual([delegate, delegate]);
});
