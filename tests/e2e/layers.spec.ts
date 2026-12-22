import type { Page } from '@playwright/test';
import {
  chooseSource,
  colorAt,
  expect,
  openPanel,
  openVirtualCamera,
  startCamera,
  test,
} from './fixtures';

const frame = (color: 0 | 1, delay: number) => [
  ...[0x21, 0xf9, 4, 0, delay, 0, 0, 0],
  ...[0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0],
  ...[2, 2, color ? 0x4c : 0x44, 1, 0],
];

/** One pixel, blue and then red. Without a delay it holds only the blue frame. */
const gif = (name: string, delay = 0) => ({
  name,
  mimeType: 'image/gif',
  buffer: Buffer.from([
    ...Buffer.from('GIF89a'),
    ...[1, 0, 1, 0, 0x80, 0, 0],
    ...[0x10, 0x10, 0xe0, 0xe0, 0x10, 0x10],
    ...frame(0, delay),
    ...(delay ? frame(1, delay) : []),
    0x3b,
  ]),
});

const addPicture = async (studio: Page, file = gif('azul.gif')) => {
  await studio.locator('[data-file="layer"]').setInputFiles(file);
  await expect(layer(studio, file.name)).toBeVisible();
};
const layer = (studio: Page, name: string) =>
  studio.getByRole('button', { name: `Camada ${name}`, exact: true });

/** Drags from one point of the picture to another, both as fractions of it. */
async function drag(studio: Page, from: [number, number], to: [number, number]) {
  const box = await studio.getByTestId('layer-editor').boundingBox();
  if (!box) throw new Error('No editor');
  await studio.mouse.move(box.x + box.width * from[0], box.y + box.height * from[1]);
  await studio.mouse.down();
  await studio.mouse.move(box.x + box.width * to[0], box.y + box.height * to[1], { steps: 5 });
  await studio.mouse.up();
}

test('puts a picture over the source, and only the source is mirrored', async ({
  openSite,
  openStudio,
}) => {
  const studio = await openStudio();
  await startCamera(studio);
  const site = await openSite();
  await openVirtualCamera(site);
  await studio.bringToFront();
  await addPicture(studio);
  await expect.poll(() => colorAt(site, 0.78, 0.3)).toBe('blue');
  await studio.getByRole('button', { name: 'Espelhar' }).click();
  await chooseSource(studio, 'text');
  await expect.poll(() => colorAt(site, 0.78, 0.3)).toBe('blue');
  await expect.poll(() => colorAt(site, 0.22, 0.3)).not.toBe('blue');

  await drag(studio, [0.78, 0.3], [0.2, 0.6]);
  await expect.poll(() => colorAt(site, 0.2, 0.6)).toBe('blue');
  await expect.poll(() => colorAt(site, 0.78, 0.3)).not.toBe('blue');

  // 35% of 720 px is a square of 252 px, so its corner is 126 px away from the centre.
  const corner: [number, number] = [0.2 + 126 / 1280, 0.6 + 126 / 720];
  expect(await colorAt(site, 0.34, 0.6)).not.toBe('blue');
  await drag(studio, corner, [0.2 + 200 / 1280, 0.6 + 200 / 720]);
  await expect.poll(() => colorAt(site, 0.34, 0.6)).toBe('blue');

  await layer(studio, 'azul.gif').focus();
  for (let i = 0; i < 10; i++) await studio.keyboard.press('Shift+ArrowRight');
  await expect.poll(() => colorAt(site, 0.7, 0.6)).toBe('blue');
  await studio.keyboard.press('Delete');
  await expect.poll(() => colorAt(site, 0.7, 0.6)).not.toBe('blue');
});

test('writes text over the source and stacks layers', async ({ openStudio }) => {
  const studio = await openStudio();
  await studio.getByRole('button', { name: 'Adicionar texto' }).click();
  await studio.getByLabel('Texto da camada').fill('');
  await studio.getByLabel('Texto da camada').pressSequentially('████████');
  await studio.getByLabel('Cor da letra').fill('#1010e0');
  await expect.poll(() => colorAt(studio, 0.5, 0.85)).toBe('blue');

  await studio.getByRole('button', { name: 'Adicionar texto' }).click();
  await studio.getByLabel('Texto da camada').fill('████████');
  await studio.getByLabel('Cor da letra').fill('#e01010');
  await expect.poll(() => colorAt(studio, 0.5, 0.85)).toBe('red');
  await studio.getByRole('button', { name: 'Enviar para trás' }).click();
  await expect.poll(() => colorAt(studio, 0.5, 0.85)).toBe('blue');
});

test('animates a GIF', async ({ openStudio }) => {
  const studio = await openStudio();
  await addPicture(studio, gif('pisca.gif', 30));
  for (const color of ['blue', 'red', 'blue']) {
    await expect.poll(() => colorAt(studio, 0.78, 0.3), { intervals: [50] }).toBe(color);
  }
});

test('brings layers back with a new engine, and the side panel hides them', async ({
  openStudio,
  worker,
}) => {
  const studio = await openStudio();
  await addPicture(studio);
  await expect.poll(() => colorAt(studio, 0.78, 0.3)).toBe('blue');
  await studio.waitForTimeout(400);
  await worker.evaluate(() => chrome.offscreen.closeDocument());
  await expect.poll(() => colorAt(studio, 0.05, 0.3), { timeout: 10_000 }).not.toBe('none');
  await expect.poll(() => colorAt(studio, 0.78, 0.3), { timeout: 10_000 }).toBe('blue');

  const panel = await openPanel(studio);
  await expect.poll(() => colorAt(panel, 0.78, 0.3)).toBe('blue');
  await panel.getByRole('button', { name: 'Esconder azul.gif' }).click();
  await expect.poll(() => colorAt(panel, 0.78, 0.3)).not.toBe('blue');
  await expect(layer(studio, 'azul.gif')).toBeHidden();
  await panel.getByRole('button', { name: 'Mostrar azul.gif' }).click();
  await expect.poll(() => colorAt(panel, 0.78, 0.3)).toBe('blue');
});

test('explains files it cannot use and stops at eight layers', async ({ openStudio }) => {
  const studio = await openStudio();
  const input = studio.locator('[data-file="layer"]');
  await input.setInputFiles({ ...gif('x.gif'), buffer: Buffer.from('nope') });
  await expect(studio.getByText('O Chrome não consegue abrir este arquivo')).toBeVisible();
  await input.setInputFiles({ ...gif('x.gif'), buffer: Buffer.alloc(10 * 1024 * 1024 + 1) });
  await expect(studio.getByText('Este arquivo passa de 10 MB')).toBeVisible();
  const add = studio.getByRole('button', { name: 'Adicionar texto' });
  for (let i = 0; i < 8; i++) await add.click();
  await expect(add).toBeDisabled();
  await expect(studio.getByRole('list', { name: 'Camadas' }).getByRole('listitem')).toHaveCount(8);

  for (const width of [320, 390, 768, 1440]) {
    await studio.setViewportSize({ width, height: 844 });
    const overflow = await studio.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `${width} px`).toBe(0);
  }
});
