import { readFile } from 'node:fs/promises';
import type { BrowserContext, Frame, Page } from '@playwright/test';
import { expect, LABEL, openVirtualCamera, picture, stage, startCamera, test } from './fixtures';

const TEAMS = 'https://teams.microsoft.com';
const OTHER = 'https://calls.example.com';

/** Serves the test page at real call addresses, without reaching the network. */
async function openCall(
  context: BrowserContext,
  origin: string,
  { path = '/', allowed = true } = {},
): Promise<Page> {
  const body = await readFile('test-page/index.html', 'utf8');
  await context.route(`${origin}/**`, (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: route.request().url().endsWith('/framed')
        ? '<iframe src="/call" allow="camera" width="900" height="700"></iframe>'
        : body,
    }),
  );
  if (allowed) await context.grantPermissions(['camera', 'microphone'], { origin });
  const page = await context.newPage();
  await page.goto(origin + path);
  return page;
}

const cameras = (page: Page | Frame) =>
  page.evaluate(async () => {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter(({ kind }) => kind === 'videoinput').map(({ label }) => label);
  });

test('works in any two sites at the same time and names them', async ({ context, openStudio }) => {
  const studio = await openStudio();
  await startCamera(studio);
  const teams = await openCall(context, TEAMS);
  await openVirtualCamera(teams);
  await expect.poll(() => picture(teams)).toBe('pattern');
  await expect(stage(studio)).toContainText('Em uso em Microsoft Teams');

  const site = await openCall(context, OTHER);
  await openVirtualCamera(site);
  await expect.poll(() => picture(site)).toBe('pattern');
  await expect(stage(studio)).toContainText('Em uso em 2 sites');
});

test('works when the call runs in a frame', async ({ context, openStudio }) => {
  await openStudio();
  const page = await openCall(context, TEAMS, { path: '/framed' });
  const frame = page.frame({ url: `${TEAMS}/call` });
  if (!frame) throw new Error('The frame did not load');
  await expect.poll(() => cameras(frame)).toContain(LABEL);
});

test('stays invisible to a site without camera permission, even when it asks the bridge', async ({
  context,
  openStudio,
}) => {
  const studio = await openStudio();
  await startCamera(studio);
  const page = await openCall(context, OTHER, { allowed: false });
  expect(await cameras(page)).not.toContain(LABEL);
  const ask = (kind: string) =>
    page.evaluate(
      (wanted) =>
        new Promise((resolve) => {
          const { port1, port2 } = new MessageChannel();
          port1.onmessage = ({ data }) => resolve(data);
          port1.postMessage({ type: 'open', size: {} });
          window.postMessage({ source: 'virtual-camera-studio', kind: wanted }, '*', [port2]);
        }),
      kind,
    );
  expect(await ask('describe')).toBeNull();
  expect(await ask('consume')).toEqual({ type: 'error', code: 'permission-denied' });
});

test('appears without a reload once the site gets camera permission', async ({
  context,
  openStudio,
}) => {
  await openStudio();
  const page = await openCall(context, OTHER, { allowed: false });
  expect(await cameras(page)).not.toContain(LABEL);
  await context.grantPermissions(['camera', 'microphone'], { origin: OTHER });
  await expect.poll(() => cameras(page)).toContain(LABEL);
});
