import type { Page } from '@playwright/test';
import { chooseSource, colorAt, expect, halves, sourceButton, test } from './fixtures';

/** Turned so that red is on top and blue below, with half the picture cut off by the output. */
async function openPicture(studio: Page) {
  await studio.locator('[data-file="image"]').setInputFiles(await halves(studio));
  await expect(sourceButton(studio, 'image')).toHaveAttribute('aria-pressed', 'true');
  await studio.getByRole('button', { name: 'Girar 0°' }).click();
  await expect.poll(() => colorAt(studio, 0.5, 0.25)).toBe('red');
  await expect.poll(() => colorAt(studio, 0.5, 0.75)).toBe('blue');
}

const surface = (studio: Page) => studio.getByRole('button', { name: 'Enquadrar a imagem' });

async function dragDown(studio: Page, fraction: number) {
  const box = await surface(studio).boundingBox();
  if (!box) throw new Error('Nothing to drag');
  const x = box.x + box.width / 2;
  await studio.mouse.move(x, box.y + 5);
  await studio.mouse.down();
  await studio.mouse.move(x, box.y + 5 + box.height * fraction, { steps: 5 });
  await studio.mouse.up();
}

test('drags the picture into place, by mouse and keyboard, and resets it', async ({
  openStudio,
}) => {
  const studio = await openStudio();
  await openPicture(studio);
  await dragDown(studio, 0.35);
  await expect.poll(() => colorAt(studio, 0.5, 0.75)).toBe('red');
  await expect.poll(() => colorAt(studio, 0.5, 0.95)).toBe('blue');
  for (let i = 0; i < 9; i++) await studio.keyboard.press('Shift+ArrowUp');
  await expect.poll(() => colorAt(studio, 0.5, 0.25)).toBe('blue');
  await studio.getByRole('button', { name: 'Restaurar', exact: true }).click();
  await studio.getByRole('button', { name: 'Girar 0°' }).click();
  await expect.poll(() => colorAt(studio, 0.5, 0.25)).toBe('red');
});

test('zooms a source that already fits, which then can be dragged', async ({
  context,
  openStudio,
}) => {
  await context.grantPermissions(['camera', 'microphone']);
  const studio = await openStudio();
  await chooseSource(studio, 'pattern');
  await expect(surface(studio)).toBeHidden();
  await expect(studio.getByRole('slider', { name: 'Zoom' })).toBeHidden();
  await chooseSource(studio, 'webcam');
  await expect(studio.getByRole('slider', { name: 'Zoom' })).toBeVisible();
  await expect(surface(studio)).toBeHidden();
  await studio.getByRole('slider', { name: 'Zoom' }).press('End');
  await expect(surface(studio)).toBeVisible();
});

test('brings the last picture back, framed as it was, until it is forgotten', async ({
  openStudio,
  worker,
}) => {
  const studio = await openStudio();
  await openPicture(studio);
  await dragDown(studio, 0.35);
  await expect.poll(() => colorAt(studio, 0.5, 0.75)).toBe('red');
  await studio.waitForTimeout(500);
  await worker.evaluate(() => chrome.offscreen.closeDocument());
  await expect.poll(() => colorAt(studio, 0.5, 0.95), { timeout: 10_000 }).toBe('blue');
  await expect.poll(() => colorAt(studio, 0.5, 0.75)).toBe('red');

  await chooseSource(studio, 'pattern');
  await chooseSource(studio, 'image');
  await expect.poll(() => colorAt(studio, 0.5, 0.75)).toBe('red');

  await chooseSource(studio, 'pattern');
  await studio.getByRole('button', { name: 'Configurações' }).click();
  await studio.getByRole('button', { name: 'Esquecer' }).click();
  await expect(studio.getByText('Última imagem')).toBeHidden();
  await studio.keyboard.press('Escape');
  const chooser = studio.waitForEvent('filechooser');
  await sourceButton(studio, 'image').click();
  await chooser;
});
