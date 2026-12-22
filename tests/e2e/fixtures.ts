import path from 'node:path';
import {
  type BrowserContext,
  test as base,
  chromium,
  type Page,
  type Worker,
} from '@playwright/test';

export const PAGE_URL = 'http://localhost:4599';
export const LABEL = 'Virtual Camera Studio (extension)';
const EXTENSION = path.resolve('dist/chrome-mv3-e2e');

interface Fixtures {
  /** Extra browser switches. */
  switches: string[];
  context: BrowserContext;
  worker: Worker;
  openStudio: () => Promise<Page>;
  openSite: () => Promise<Page>;
}

export const test = base.extend<Fixtures>({
  switches: [[], { option: true }],
  context: async ({ switches }, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      // Lets the suite run on another Chromium build, such as the version users have.
      ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
      args: [
        `--disable-extensions-except=${EXTENSION}`,
        `--load-extension=${EXTENSION}`,
        '--use-fake-device-for-media-stream',
        ...switches,
      ],
      // Keep Chrome's real background throttling.
      ignoreDefaultArgs: [
        '--disable-background-timer-throttling',
        '--disable-backgrounding-occluded-windows',
        '--disable-renderer-backgrounding',
      ],
    });
    await context.grantPermissions(['camera', 'microphone'], { origin: PAGE_URL });
    await use(context);
    await context.close();
  },
  worker: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    await use(worker);
  },
  openStudio: async ({ context, worker }, use) => {
    await use(async () => {
      const page = await context.newPage();
      await page.goto(`chrome-extension://${new URL(worker.url()).host}/studio.html`);
      await chooseSource(page, 'pattern');
      return page;
    });
  },
  openSite: async ({ context, worker: _ready }, use) => {
    await use(async () => {
      const page = await context.newPage();
      await page.goto(PAGE_URL);
      return page;
    });
  },
});
export const expect = test.expect;

/** Grants the page camera names and waits until the list shows them. */
export async function listCameras(page: Page): Promise<void> {
  await page.locator('#refresh').click();
  await expect(page.locator('#cameras option').last()).toHaveText(LABEL);
}

export async function openVirtualCamera(page: Page): Promise<void> {
  await listCameras(page);
  await page.locator('#cameras').selectOption({ label: LABEL });
  await page.locator('#open').click();
  await expect(page.locator('#info')).toContainText(`${LABEL}: `);
}

/** Recognises the two pictures the engine can send by sampling the magenta bar, a colour Chrome's fake webcam never shows. */
export const picture = (page: Page) =>
  page.evaluate(() => {
    const video = document.querySelector('video');
    if (!video?.videoWidth) return 'none';
    const ctx = new OffscreenCanvas(1, 1).getContext('2d');
    if (!ctx) return 'none';
    ctx.drawImage(video, (video.videoWidth * 4.5) / 7, video.videoHeight / 4, 1, 1, 0, 0, 1, 1);
    const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
    if (r > 150 && b > 150 && g < 90) return 'pattern';
    return Math.max(r, g, b) < 60 ? 'standby' : `other ${r},${g},${b}`;
  });

/** Playwright does not track offscreen documents, so the engine is reached through the browser. */
export async function engineTarget(context: BrowserContext) {
  const browser = context.browser();
  if (!browser) throw new Error('No browser');
  const cdp = await browser.newBrowserCDPSession();
  const { targetInfos } = await cdp.send('Target.getTargets');
  const target = targetInfos.find(({ url }) => url.includes('/offscreen.html'));
  if (!target) throw new Error('The engine is not running');
  const { sessionId } = await cdp.send('Target.attachToTarget', {
    targetId: target.targetId,
    flatten: false,
  });
  // biome-ignore lint/suspicious/noExplicitAny: raw DevTools protocol answers.
  type Answer = any;
  const waiting = new Map<number, (result: Answer) => void>();
  cdp.on('Target.receivedMessageFromTarget', ({ message }) => {
    const { id, result } = JSON.parse(message);
    waiting.get(id)?.(result);
    waiting.delete(id);
  });
  let lastId = 0;
  const send = (method: string, params: object = {}): Promise<Answer> =>
    new Promise((resolve) => {
      const id = ++lastId;
      waiting.set(id, resolve);
      const message = JSON.stringify({ id, method, params });
      void cdp.send('Target.sendMessageToTarget', { sessionId, message });
    });

  return {
    /** Addresses outside the extension that the engine has loaded. */
    async requests(): Promise<string[]> {
      const { result } = await send('Runtime.evaluate', {
        expression:
          "performance.getEntriesByType('resource').map((e) => e.name).filter((n) => !n.startsWith(location.origin) && !n.startsWith('blob:'))",
        returnByValue: true,
      });
      return result.value;
    },
    /** What is still alive after garbage collection. */
    async usage(): Promise<{ heapKb: number; connections: number; webcams: number }> {
      await send('HeapProfiler.collectGarbage');
      const count = async (type: string, matches: string): Promise<number> => {
        const prototype = await send('Runtime.evaluate', { expression: `${type}.prototype` });
        const { objects } = await send('Runtime.queryObjects', {
          prototypeObjectId: prototype.result.objectId,
        });
        const { result } = await send('Runtime.callFunctionOn', {
          objectId: objects.objectId,
          functionDeclaration: `function () { return this.filter(${matches}).length; }`,
          returnByValue: true,
        });
        await send('Runtime.releaseObject', { objectId: objects.objectId });
        return result.value;
      };
      const connections = await count('RTCPeerConnection', '() => true');
      const webcams = await count(
        'MediaStreamTrack',
        // Prototypes of derived types are listed too, and have no state to read.
        "(track) => !Object.hasOwn(track, 'constructor') && track.readyState === 'live' && track.label.startsWith('fake_device')",
      );
      // The searches above leave more than a megabyte of garbage of their own.
      await send('HeapProfiler.collectGarbage');
      const { usedSize } = await send('Runtime.getHeapUsage');
      return { heapKb: Math.round(usedSize / 1024), connections, webcams };
    },
  };
}

export const sourceButton = (page: Page, kind: string) => page.locator(`[data-source="${kind}"]`);

export async function chooseSource(page: Page, kind: string): Promise<void> {
  await sourceButton(page, kind).click();
  await base.expect(sourceButton(page, kind)).toHaveAttribute('aria-pressed', 'true');
}

export const startCamera = (page: Page) =>
  page.getByRole('button', { name: 'Iniciar câmera' }).click();
export const stopCamera = (page: Page) =>
  page.getByRole('button', { name: 'Parar câmera' }).click();
export const stage = (page: Page) => page.getByRole('region', { name: 'Preview' });

/** Colour name at a point of the picture, given as fractions of its size. */
export const colorAt = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([fx, fy]) => {
      const video = document.querySelector('video');
      const ctx = new OffscreenCanvas(1, 1).getContext('2d');
      if (!video?.videoWidth || !ctx) return 'none';
      ctx.drawImage(video, video.videoWidth * fx, video.videoHeight * fy, 1, 1, 0, 0, 1, 1);
      const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
      if (Math.max(r, g, b) < 50) return 'black';
      if (r > 130 && g < 90 && b < 90) return 'red';
      if (b > 130 && r < 90 && g < 90) return 'blue';
      return `${r},${g},${b}`;
    },
    [x, y] as const,
  );

export const openPanel = async (studio: Page) => {
  const panel = await studio.context().newPage();
  await panel.setViewportSize({ width: 360, height: 800 });
  await panel.goto(studio.url().replace('studio.html', 'sidepanel.html'));
  await expect(panel.getByLabel('Fonte')).toBeEnabled();
  return panel;
};

/** 400 × 400 picture: left half red, right half blue. */
export async function halves(page: Page) {
  const bytes = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(400, 400);
    const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
    ctx.fillStyle = '#e01010';
    ctx.fillRect(0, 0, 200, 400);
    ctx.fillStyle = '#1010e0';
    ctx.fillRect(200, 0, 200, 400);
    return [...new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer())];
  });
  return { name: 'halves.png', mimeType: 'image/png', buffer: Buffer.from(bytes) };
}
