import { readFile } from 'node:fs/promises';
import type { BrowserContext, Frame, Page } from '@playwright/test';
import { expect, LABEL, openVirtualCamera, picture, stage, startCamera, test } from './fixtures';

const TEAMS = 'https://teams.microsoft.com';
const OTHER = 'https://calls.example.com';

/** Serves the test page at real call addresses, without reaching the network. */
async function openCall(context: BrowserContext, origin: string, path = '/'): Promise<Page> {
  const body = await readFile('test-page/index.html', 'utf8');
  await context.route(`${origin}/**`, (route) =>
    route.fulfill({
      contentType: 'text/html; charset=utf-8',
      body: route.request().url().endsWith('/framed')
        ? '<iframe src="/call" allow="camera" width="900" height="700"></iframe>'
        : body,
    }),
  );
  await context.grantPermissions(['camera', 'microphone'], { origin });
  const page = await context.newPage();
  await page.goto(origin + path);
  return page;
}

const cameras = (page: Page | Frame) =>
  page.evaluate(async () => {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter(({ kind }) => kind === 'videoinput').map(({ label }) => label);
  });

test('works in two activated sites at the same time and names them', async ({
  context,
  openSite,
  openStudio,
}) => {
  const studio = await openStudio();
  await startCamera(studio);
  const teams = await openCall(context, TEAMS);
  await openVirtualCamera(teams);
  await expect.poll(() => picture(teams)).toBe('pattern');
  await expect(stage(studio)).toContainText('Em uso em Microsoft Teams');

  const site = await openSite();
  await openVirtualCamera(site);
  await expect.poll(() => picture(site)).toBe('pattern');
  await expect(stage(studio)).toContainText('Em uso em 2 sites');
});

test('works when the call runs in a frame', async ({ context, openStudio }) => {
  await openStudio();
  const page = await openCall(context, TEAMS, '/framed');
  const frame = page.frame({ url: `${TEAMS}/call` });
  if (!frame) throw new Error('The frame did not load');
  await expect.poll(() => cameras(frame)).toContain(LABEL);
});

test('stays out of sites the user did not activate', async ({ context, openStudio }) => {
  await openStudio();
  const page = await openCall(context, OTHER);
  expect((await cameras(page)).length).toBeGreaterThan(0);
  expect(await cameras(page)).not.toContain(LABEL);
});

test('lists known sites, shows the active ones and refuses unsafe addresses', async ({
  openStudio,
}) => {
  const studio = await openStudio();
  await studio.getByRole('button', { name: 'Sites' }).click();
  const dialog = studio.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Desativar Microsoft Teams' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Ativar Google Meet' })).toBeVisible();
  await dialog.getByLabel('Outro site').fill('http://example.com');
  await dialog.getByRole('button', { name: 'Ativar', exact: true }).click();
  await expect(dialog.getByRole('status')).toContainText('Este endereço não serve');
});
