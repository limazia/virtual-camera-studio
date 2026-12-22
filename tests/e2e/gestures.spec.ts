import type { Page } from '@playwright/test';
import type { EngineState, StudioCommand } from '../../src/messaging/studio-protocol';
import { DEFAULT_GESTURES, GESTURES, type Gesture } from '../../src/shared/gestures';
import { expect, openPanel, openVirtualCamera, PAGE_URL, startCamera, test } from './fixtures';

/** Talks to the engine like the interface does. */
async function link(page: Page) {
  await page.evaluate(() => {
    const port = chrome.runtime.connect({ name: 'studio' });
    const seen: unknown[] = [];
    const shared = { port, seen, state: undefined as unknown };
    port.onMessage.addListener(({ state }) => {
      shared.state = state;
      const last = JSON.stringify(state.lastGesture);
      if (state.lastGesture && last !== JSON.stringify(seen.at(-1))) seen.push(state.lastGesture);
    });
    Object.assign(window, { engineLink: shared });
  });
  type Link = { port: chrome.runtime.Port; seen: { gesture: string }[]; state: EngineState };
  type Linked = { engineLink: Link };
  return {
    send: (command: StudioCommand) =>
      page.evaluate((c) => (window as unknown as Linked).engineLink.port.postMessage(c), command),
    state: () => page.evaluate(() => (window as unknown as Linked).engineLink.state),
    seen: () =>
      page.evaluate(() => (window as unknown as Linked).engineLink.seen.map((s) => s.gesture)),
  };
}

// The reel takes nine seconds and is watched more than once.
test('a thumbs up lights an aura and a peace sign flashes, on the site too', async ({
  openStudio,
  openSite,
}) => {
  test.setTimeout(90_000);
  const studio = await openStudio();
  const engine = await link(studio);
  // Nothing, a thumbs up, nothing and a peace sign, over and over. Nine seconds in all.
  await studio.locator('[data-file="video"]').setInputFiles('tests/fixtures/hands.webm');
  await expect.poll(async () => (await engine.state())?.source?.kind).toBe('video');
  await startCamera(studio);
  const site = await openSite();
  await openVirtualCamera(site);

  /** The brightest and the bluest moment of the picture so far. */
  await site.evaluate(() => {
    const video = document.querySelector('video') as HTMLVideoElement;
    const ctx = new OffscreenCanvas(32, 18).getContext('2d', { willReadFrequently: true });
    const peak = { bright: 0, blue: 0 };
    Object.assign(window, { peak });
    const look = () => {
      ctx?.drawImage(video, 0, 0, 32, 18);
      const data = ctx?.getImageData(0, 0, 32, 18).data ?? [];
      let [bright, blue] = [0, 0];
      for (let i = 0; i < data.length; i += 4) {
        const [r = 0, g = 0, b = 0] = [data[i], data[i + 1], data[i + 2]];
        bright += (r + g + b) / 3 / 576;
        blue += Math.max(0, b - r) / 576;
      }
      peak.bright = Math.max(peak.bright, bright);
      peak.blue = Math.max(peak.blue, blue);
    };
    // Callbacks tied to drawing stop in a page that is not on screen.
    setInterval(look, 50);
  });
  const peak = (colour: 'bright' | 'blue') =>
    site.evaluate(
      (name) => (window as unknown as { peak: Record<string, number> }).peak[name],
      colour,
    );
  /** One at a time, because an aura darkens the background that a flash lights. */
  const only = (gesture: Gesture) => {
    const reactions = structuredClone(DEFAULT_GESTURES.reactions);
    for (const name of GESTURES) reactions[name].enabled = name === gesture;
    return engine.send({
      type: 'set-gestures',
      gestures: { enabled: true, volume: 80, reactions },
    });
  };
  // Long enough for the reel to come round three times.
  const slowly = { timeout: 30_000 };

  await only('peace');
  // The pictures alone reach 154, and have no blue.
  await expect.poll(() => peak('bright'), slowly).toBeGreaterThan(180);
  expect(new Set(await engine.seen())).toEqual(new Set(['peace']));
  expect(await peak('blue')).toBeLessThan(2);
  await only('thumbs-up');
  await expect.poll(() => peak('blue'), slowly).toBeGreaterThan(5);
  expect(new Set(await engine.seen())).toEqual(new Set(['peace', 'thumbs-up']));

  await engine.send({ type: 'set-gestures', gestures: DEFAULT_GESTURES });
  await expect.poll(async () => (await engine.state()).gestureStatus).toBe('off');
});

test('sets gestures up in the studio, tries one, and the side panel turns them off', async ({
  openStudio,
}) => {
  const studio = await openStudio();
  const area = studio.locator('section', {
    has: studio.getByRole('heading', { name: 'Gestos', exact: true }),
  });
  const main = area.getByRole('switch', { name: 'Gestos' });
  await expect(main).not.toBeChecked();
  await main.click();
  await expect(area.getByText('Escolha uma dessas fontes')).toBeVisible();
  const tryPeace = area.getByRole('button', { name: 'Testar Sinal de paz' });
  await expect(tryPeace).toBeDisabled();

  await studio.locator('[data-file="video"]').setInputFiles('tests/fixtures/hands.webm');
  await expect(tryPeace).toBeEnabled({ timeout: 20_000 });
  const row = area.getByRole('button', { name: /^Sinal de paz/ });
  await area.getByRole('switch', { name: 'Joinha' }).click();
  await area.getByRole('switch', { name: 'Sinal de paz' }).click();
  await expect(row).toContainText('Desligado');
  await tryPeace.click();
  await expect(area.locator('[data-seen="true"]')).toContainText('Sinal de paz');
  await expect(area.locator('[data-seen="true"]')).toHaveCount(0);

  await area.getByRole('switch', { name: 'Sinal de paz' }).click();
  await row.click();
  await area.getByRole('combobox', { name: 'Efeito' }).selectOption({ label: 'Aura' });
  await area.getByRole('combobox', { name: 'Som' }).selectOption({ label: 'Nenhum' });
  await expect(row).toHaveText('Sinal de pazAura');

  const panel = await openPanel(studio);
  const remote = panel.getByRole('switch', { name: 'Gestos' });
  await expect(remote).toBeChecked();
  await remote.click();
  await expect(main).not.toBeChecked();
  // Saving waits a moment for the last change.
  await studio.waitForTimeout(500);
  await studio.reload();
  await main.click();
  await expect(row).toHaveText('Sinal de pazAura');
});

test('the extension cannot reach the network', async ({ openStudio }) => {
  const studio = await openStudio();
  const reached = await studio.evaluate(
    (url) =>
      fetch(url).then(
        () => true,
        () => false,
      ),
    PAGE_URL,
  );
  expect(reached).toBe(false);
});

test.describe('without a graphics card', () => {
  test.use({ switches: ['--disable-gpu'] });

  test('recognises gestures on the processor', async ({ openStudio }) => {
    test.setTimeout(60_000);
    const studio = await openStudio();
    const engine = await link(studio);
    await studio.locator('[data-file="video"]').setInputFiles('tests/fixtures/hands.webm');
    await expect.poll(async () => (await engine.state())?.source?.kind).toBe('video');
    await engine.send({ type: 'set-gestures', gestures: { ...DEFAULT_GESTURES, enabled: true } });
    // A busy machine may miss a gesture the first time the reel comes round.
    await expect
      .poll(async () => new Set(await engine.seen()), { timeout: 30_000 })
      .toEqual(new Set(['peace', 'thumbs-up']));
  });
});
