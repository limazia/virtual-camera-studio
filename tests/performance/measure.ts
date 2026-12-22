/**
 * Measures the built extension with the studio, the side panel and a site open together.
 * Run `yarn test:performance`. Results depend on the computer and on what else is running.
 */
import { execFileSync, spawn } from 'node:child_process';
import path from 'node:path';
import { chromium } from '@playwright/test';

const EXTENSION = path.resolve('dist/chrome-mv3-e2e');
const SITE = 'http://localhost:4599';
const SECONDS = 8;
const CASES = [
  ['480p', '30', 'pattern'],
  ['720p', '30', 'pattern'],
  ['1080p', '30', 'pattern'],
  ['1080p', '60', 'pattern'],
  ['720p', '30', 'video'],
  ['720p', '30', 'gestures'],
  ['1080p', '60', 'gestures'],
] as const;

const server = spawn('node', ['test-page/server.mjs']);
const context = await chromium.launchPersistentContext('', {
  headless: false,
  ...(process.env.CHROMIUM_PATH
    ? { executablePath: process.env.CHROMIUM_PATH }
    : { channel: 'chromium' }),
  args: [
    `--disable-extensions-except=${EXTENSION}`,
    `--load-extension=${EXTENSION}`,
    '--use-fake-device-for-media-stream',
  ],
});

const run = (command: string, args: string[]) => {
  try {
    return execFileSync(command, args, { encoding: 'utf8' });
  } catch {
    return '';
  }
};
const percentile = (values: number[], at: number) =>
  values.sort((a, b) => a - b)[Math.floor(values.length * at)] ?? Number.NaN;

try {
  await context.grantPermissions(['camera', 'microphone']);
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const base = `chrome-extension://${new URL(worker.url()).host}`;
  const cdp = await context.browser()?.newBrowserCDPSession();
  if (!cdp) throw new Error('No browser');
  const processes = async () => (await cdp.send('SystemInfo.getProcessInfo')).processInfo;

  const openWindow = async (url: string) => {
    const opened = context.waitForEvent('page');
    // Separate windows, so no page is hidden behind a tab.
    await worker.evaluate((target) => chrome.windows.create({ url: target, focused: false }), url);
    const page = await opened;
    await page.waitForLoadState();
    return page;
  };
  const studio = await openWindow(`${base}/studio.html`);
  await studio.locator('[data-source="pattern"]').click();
  await openWindow(`${base}/sidepanel.html`);
  const site = await openWindow(SITE);
  await site.locator('#refresh').click();
  await site.locator('#cameras option').nth(1).waitFor({ state: 'attached' });
  await site.locator('#cameras').selectOption({ label: 'Virtual Camera Studio (extension)' });
  await studio.getByRole('button', { name: 'Iniciar câmera' }).click();
  await site.locator('#open').click();

  const setGestures = (enabled: boolean) =>
    studio.evaluate(
      (on) =>
        new Promise<void>((resolve) => {
          const port = chrome.runtime.connect({ name: 'studio' });
          port.onMessage.addListener(({ state }) => {
            if (state.gestures.enabled === on) {
              // Left open, it would undo the next change.
              port.disconnect();
              return resolve();
            }
            port.postMessage({
              type: 'set-gestures',
              gestures: { ...state.gestures, enabled: on },
            });
          });
        }),
      enabled,
    );

  const rows = [];
  for (const [resolution, frameRate, picture] of CASES) {
    if (picture === 'video') {
      await studio.locator('[data-file="video"]').setInputFiles('tests/fixtures/hands.webm');
    }
    await setGestures(picture === 'gestures');
    await studio.getByRole('radio', { name: resolution }).click();
    await studio.getByRole('radio', { name: frameRate, exact: true }).click();
    await site.waitForTimeout(3000);
    const before = await processes();
    const began = performance.now();
    const samples = await site.evaluate(async (count) => {
      const collected: { frames: number; delays: number[] }[] = [];
      for (let i = 0; i < count; i++) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        collected.push((window as unknown as { sample: (typeof collected)[0] }).sample);
      }
      return collected;
    }, SECONDS);
    const elapsed = (performance.now() - began) / 1000;
    const after = await processes();
    const cpu = (wanted: (type: string) => boolean) => {
      const total = after
        .filter(({ type }) => wanted(type))
        .reduce((sum, { id, cpuTime }) => {
          return sum + cpuTime - (before.find((old) => old.id === id)?.cpuTime ?? 0);
        }, 0);
      return `${Math.round((total / elapsed) * 100)}%`;
    };
    // Only the test pattern carries the time that a delay is read from.
    const timed = picture === 'pattern';
    const delays = samples.flatMap((sample) => sample.delays);
    const memory = run('ps', ['-o', 'rss=', '-p', after.map(({ id }) => id).join(',')])
      .trim()
      .split('\n')
      .reduce((sum, value) => sum + Number(value), 0);
    const gpu = run('ioreg', ['-r', '-d', '1', '-c', 'IOAccelerator']).match(
      /"Device Utilization %"=(\d+)/,
    );
    rows.push({
      output: `${resolution} ${frameRate} ${picture}`,
      fps: Math.round((samples.reduce((s, { frames }) => s + frames, 0) / elapsed) * 10) / 10,
      'delay p50 ms': timed ? percentile(delays, 0.5) : 'unknown',
      'delay p95 ms': timed ? percentile(delays, 0.95) : 'unknown',
      'CPU, all processes': cpu(() => true),
      'CPU, GPU process': cpu((type) => type === 'GPU'),
      'memory MB': Math.round(memory / 1024),
      'GPU, whole system': gpu ? `${gpu[1]}%` : 'unknown',
    });
  }
  console.log(`Chrome ${context.browser()?.version()}. CPU: 100% is one core.`);
  console.table(rows);
} finally {
  await context.close();
  server.kill();
}
