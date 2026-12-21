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
  context: BrowserContext;
  worker: Worker;
  openStudio: () => Promise<Page>;
  openSite: () => Promise<Page>;
}

export const test = base.extend<Fixtures>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright requires a destructured argument.
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      // Lets the suite run on another Chromium build, such as the version users have.
      ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
      args: [
        `--disable-extensions-except=${EXTENSION}`,
        `--load-extension=${EXTENSION}`,
        '--use-fake-device-for-media-stream',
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
    await base.expect
      .poll(() =>
        worker.evaluate(async () => (await chrome.scripting.getRegisteredContentScripts()).length),
      )
      .toBe(2);
    await use(worker);
  },
  openStudio: async ({ context, worker }, use) => {
    await use(async () => {
      const page = await context.newPage();
      await page.goto(`chrome-extension://${new URL(worker.url()).host}/studio.html`);
      await page.locator('#source').selectOption('pattern');
      await base.expect(page.locator('#toggle')).toBeEnabled();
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

/** Playwright does not track offscreen documents, so the engine is inspected from its own page. */
export async function engineTarget(context: BrowserContext) {
  const browser = context.browser();
  if (!browser) throw new Error('No browser');
  const cdp = await browser.newBrowserCDPSession();
  const { targetInfos } = await cdp.send('Target.getTargets');
  const target = targetInfos.find(({ url }) => url.endsWith('/offscreen.html'));
  if (!target) throw new Error('The engine is not running');
  const { sessionId } = await cdp.send('Target.attachToTarget', {
    targetId: target.targetId,
    flatten: false,
  });
  const requests = async (): Promise<string[]> => {
    const reply = new Promise<string>((resolve) => {
      cdp.on('Target.receivedMessageFromTarget', ({ message }) => resolve(message));
    });
    await cdp.send('Target.sendMessageToTarget', {
      sessionId,
      message: JSON.stringify({
        id: 1,
        method: 'Runtime.evaluate',
        params: {
          expression:
            "performance.getEntriesByType('resource').map((e) => e.name).filter((n) => !n.startsWith(location.origin) && !n.startsWith('blob:'))",
          returnByValue: true,
        },
      }),
    });
    return JSON.parse(await reply).result.result.value;
  };
  return { requests };
}
