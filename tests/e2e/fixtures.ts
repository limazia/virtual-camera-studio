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
const EXTENSION = path.resolve('.output/chrome-mv3-e2e');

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

/** Recognises the two pictures the engine can send by sampling the middle of the green bar. */
export const picture = (page: Page) =>
  page.evaluate(() => {
    const video = document.querySelector('video');
    if (!video?.videoWidth) return 'none';
    const ctx = new OffscreenCanvas(1, 1).getContext('2d');
    if (!ctx) return 'none';
    ctx.drawImage(video, video.videoWidth / 2, video.videoHeight / 4, 1, 1, 0, 0, 1, 1);
    const [r = 0, g = 0, b = 0] = ctx.getImageData(0, 0, 1, 1).data;
    if (g > 130 && r < 110 && b < 130) return 'pattern';
    return Math.max(r, g, b) < 60 ? 'standby' : `other ${r},${g},${b}`;
  });
