import type { Page } from '@playwright/test';
import {
  chooseSource,
  expect,
  openVirtualCamera,
  picture,
  sourceButton,
  stage,
  startCamera,
  test,
} from './fixtures';

/** Colour name at a point of the picture, given as fractions of its size. */
const colorAt = (page: Page, x: number, y: number) =>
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

const size = (page: Page) =>
  page.evaluate(() => {
    const video = document.querySelector('video');
    return `${video?.videoWidth}x${video?.videoHeight}`;
  });

/** 400 × 400 picture: left half red, right half blue. */
async function halves(page: Page) {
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

/** Two seconds of video whose brightness changes on every frame. */
async function clip(page: Page) {
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: 'video/webm' });
    const chunks: Blob[] = [];
    recorder.ondataavailable = ({ data }) => chunks.push(data);
    const done = new Promise((resolve) => {
      recorder.onstop = resolve;
    });
    recorder.start();
    let shade = 100;
    const timer = setInterval(() => {
      shade = shade >= 240 ? 100 : shade + 10;
      ctx.fillStyle = `rgb(20, ${shade}, 20)`;
      ctx.fillRect(0, 0, 640, 360);
    }, 33);
    await new Promise((resolve) => setTimeout(resolve, 2000));
    recorder.stop();
    clearInterval(timer);
    await done;
    return [...new Uint8Array(await new Blob(chunks).arrayBuffer())];
  });
  return { name: 'clip.webm', mimeType: 'video/webm', buffer: Buffer.from(bytes) };
}

const shades = (page: Page, samples = 12) =>
  page.evaluate(async (count) => {
    const video = document.querySelector('video') as HTMLVideoElement;
    const ctx = new OffscreenCanvas(1, 1).getContext('2d') as OffscreenCanvasRenderingContext2D;
    const seen = new Set<number>();
    for (let i = 0; i < count; i++) {
      ctx.drawImage(video, 10, 10, 1, 1, 0, 0, 1, 1);
      seen.add(Math.round((ctx.getImageData(0, 0, 1, 1).data[1] ?? 0) / 8));
      await new Promise((resolve) => setTimeout(resolve, 90));
    }
    return seen.size;
  }, samples);

test('applies fit, mirror, rotation, colour and ratio to what the site receives', async ({
  openSite,
  openStudio,
}) => {
  const studio = await openStudio();
  await studio.locator('[data-file="image"]').setInputFiles(await halves(studio));
  await expect(sourceButton(studio, 'image')).toHaveAttribute('aria-pressed', 'true');
  await startCamera(studio);
  const site = await openSite();
  await openVirtualCamera(site);
  await expect.poll(() => colorAt(site, 0.05, 0.5)).toBe('red');
  await expect.poll(() => colorAt(site, 0.95, 0.5)).toBe('blue');

  await studio.getByRole('radio', { name: 'Ajustar' }).click();
  await expect.poll(() => colorAt(site, 0.05, 0.5)).toBe('black');
  await studio.getByRole('button', { name: 'Espelhar' }).click();
  await expect.poll(() => colorAt(site, 0.4, 0.5)).toBe('blue');
  await studio.getByRole('button', { name: 'Restaurar', exact: true }).click();
  await expect.poll(() => colorAt(site, 0.4, 0.5)).toBe('red');
  await studio.getByRole('button', { name: 'Girar 0°' }).click();
  await expect.poll(() => colorAt(site, 0.5, 0.2)).toBe('red');
  await expect.poll(() => colorAt(site, 0.5, 0.8)).toBe('blue');
  await studio.getByRole('slider', { name: 'Brilho' }).press('Home');
  await expect.poll(() => colorAt(site, 0.5, 0.2)).toBe('black');

  await studio.getByRole('radio', { name: '9:16' }).click();
  await expect.poll(() => size(site), { timeout: 10_000 }).toBe('720x1280');
  await studio.getByRole('radio', { name: '1080p' }).click();
  await expect.poll(() => size(site), { timeout: 10_000 }).toBe('1080x1920');
});

test('plays, pauses and loops a local video at full rate with the studio hidden', async ({
  openSite,
  openStudio,
}) => {
  const studio = await openStudio();
  await studio.locator('[data-file="video"]').setInputFiles(await clip(studio));
  await expect(sourceButton(studio, 'video')).toHaveAttribute('aria-pressed', 'true');
  await startCamera(studio);
  const site = await openSite();
  await openVirtualCamera(site);
  // Longer than the clip, so it also proves the loop.
  await site.waitForTimeout(2500);
  expect(await shades(site)).toBeGreaterThan(4);

  await studio.bringToFront();
  await studio.getByRole('button', { name: 'Pausar' }).click();
  await expect(studio.getByRole('button', { name: 'Reproduzir' })).toBeVisible();
  await site.bringToFront();
  await site.waitForTimeout(400);
  expect(await shades(site)).toBeLessThanOrEqual(2);
  await studio.bringToFront();
  await studio.getByRole('button', { name: 'Reiniciar vídeo' }).click();
  await expect(studio.getByRole('button', { name: 'Pausar' })).toBeVisible();
});

test('explains a file it cannot open and recovers', async ({ openStudio }) => {
  const studio = await openStudio();
  await studio
    .locator('[data-file="image"]')
    .setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('nope') });
  await expect(stage(studio)).toContainText('O Chrome não consegue abrir este arquivo');
  await chooseSource(studio, 'pattern');
  await expect.poll(() => picture(studio)).toBe('pattern');
});

test('shows the typed text and keeps settings after the engine restarts', async ({
  openStudio,
  worker,
}) => {
  const studio = await openStudio();
  await chooseSource(studio, 'text');
  await studio.getByLabel('Mensagem').fill('');
  await studio.getByLabel('Mensagem').pressSequentially('Já volto, almoço');
  await studio.getByLabel('Fundo').fill('#e01010');
  await expect.poll(() => colorAt(studio, 0.05, 0.1)).toBe('red');
  await studio.getByRole('button', { name: 'Espelhar' }).click();
  await studio.waitForTimeout(400);
  await worker.evaluate(() => chrome.offscreen.closeDocument());
  await expect(studio.getByRole('button', { name: 'Espelhar' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(studio.getByLabel('Mensagem')).toHaveValue('Já volto, almoço');
  await expect.poll(() => colorAt(studio, 0.05, 0.1), { timeout: 10_000 }).toBe('red');
});

test('works from the side panel and follows the studio', async ({
  context,
  openStudio,
  worker,
}) => {
  const studio = await openStudio();
  const panel = await context.newPage();
  await panel.setViewportSize({ width: 360, height: 800 });
  await panel.goto(`chrome-extension://${new URL(worker.url()).host}/sidepanel.html`);
  await expect(panel.getByLabel('Fonte')).toHaveValue('pattern');
  await expect.poll(() => picture(panel)).toBe('pattern');
  await startCamera(panel);
  await expect(studio.getByRole('button', { name: 'Parar câmera' })).toBeAttached();
  await panel.getByLabel('Fonte').selectOption('text');
  await expect(sourceButton(studio, 'text')).toHaveAttribute('aria-pressed', 'true');
  await panel.getByRole('button', { name: 'Abrir estúdio' }).click();
  expect(context.pages().filter((page) => page.url().endsWith('/studio.html'))).toHaveLength(1);
});

test('can be operated by keyboard and remembers the theme', async ({ openStudio }) => {
  const studio = await openStudio();
  await studio.getByRole('button', { name: 'Configurações' }).focus();
  await studio.keyboard.press('Enter');
  const dialog = studio.getByRole('dialog', { name: 'Configurações' });
  await dialog.getByLabel('Tema').selectOption('dark');
  await studio.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(studio.getByRole('button', { name: 'Configurações' })).toBeFocused();
  await studio.getByRole('radio', { name: '720p' }).focus();
  await studio.keyboard.press('ArrowRight');
  await studio.keyboard.press('Space');
  await expect(studio.getByRole('radio', { name: '1080p' })).toBeChecked();
  await studio.reload();
  await expect(studio.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test.describe('screen capture', () => {
  // Accepts Chrome's picker on its own. The real picker is part of the manual script.
  test.use({ switches: ['--use-fake-ui-for-media-stream'] });

  test('shares the screen and lets go of it when nothing needs it', async ({ openStudio }) => {
    const studio = await openStudio();
    await chooseSource(studio, 'screen');
    await expect.poll(() => picture(studio)).not.toBe('pattern');
    await expect(stage(studio)).not.toContainText('macOS');
    await studio.reload();
    await studio.waitForTimeout(500);
    await expect(sourceButton(studio, 'screen')).toHaveAttribute('aria-pressed', 'false');
  });
});
