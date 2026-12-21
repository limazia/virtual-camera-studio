import {
  engineTarget,
  expect,
  LABEL,
  listCameras,
  openVirtualCamera,
  PAGE_URL,
  picture,
  test,
} from './fixtures';

test('is listed next to the physical camera', async ({ openSite }) => {
  const site = await openSite();
  await listCameras(site);
  await expect(site.locator('#cameras option')).toHaveText([/fake_device/, LABEL]);
});

test('leaves a generic camera request to the browser', async ({ openSite, openStudio }) => {
  const studio = await openStudio();
  await studio.locator('#toggle').click();
  const site = await openSite();
  const label = await site.evaluate(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    return stream.getVideoTracks()[0]?.label;
  });
  expect(label).toContain('fake_device');
});

test('delivers the source, and stopping shows a card without ending the track', async ({
  openSite,
  openStudio,
}) => {
  const studio = await openStudio();
  await expect.poll(() => picture(studio)).toBe('pattern');
  const site = await openSite();
  await openVirtualCamera(site);
  await expect.poll(() => picture(site)).toBe('standby');
  await expect(studio.locator('#status')).toContainText('Câmera parada. O site vê');

  await studio.locator('#toggle').click();
  await expect(studio.locator('#status')).toContainText('No ar');
  await expect.poll(() => picture(site)).toBe('pattern');
  await expect(site.locator('#info')).toContainText(/1280 × 720, (2[4-9]|3[0-2]) FPS, live/);

  await studio.locator('#toggle').click();
  await expect.poll(() => picture(site)).toBe('standby');
  await expect(site.locator('#info')).toContainText('live');
  await expect.poll(() => picture(studio)).toBe('pattern');
});

test('keeps streaming with the studio closed, then shuts the engine down', async ({
  openSite,
  openStudio,
  worker,
}) => {
  const engines = () =>
    worker.evaluate(
      async () =>
        (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT' as never] }))
          .length,
    );
  let studio = await openStudio();
  await studio.locator('#toggle').click();
  const site = await openSite();
  await openVirtualCamera(site);
  await studio.close();
  await expect.poll(() => picture(site)).toBe('pattern');
  await expect(site.locator('#info')).toContainText(/ (2[4-9]|3[0-2]) FPS/);
  expect(await engines()).toBe(1);

  studio = await openStudio();
  await studio.locator('#toggle').click();
  await studio.close();
  await site.close();
  await expect.poll(engines, { timeout: 12_000 }).toBe(0);
});

test('honours smaller sizes and keeps clones alive', async ({ openSite }) => {
  const site = await openSite();
  await listCameras(site);
  const result = await site.evaluate(async (label) => {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const deviceId = devices.find((device) => device.label === label)?.deviceId ?? '';
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: { deviceId: { exact: deviceId }, width: 640, height: 360 },
    });
    const track = stream.getVideoTracks()[0] as MediaStreamTrack;
    const clone = stream.clone().getVideoTracks()[0] as MediaStreamTrack;
    track.stop();
    const video = document.querySelector('video') as HTMLVideoElement;
    video.srcObject = new MediaStream([clone]);
    await new Promise((resolve) => setTimeout(resolve, 2500));
    const { width, height, deviceId: reported } = clone.getSettings();
    return {
      audio: stream.getAudioTracks().length,
      original: track.readyState,
      clone: clone.readyState,
      settings: [width, height],
      picture: [video.videoWidth, video.videoHeight],
      sameDevice: reported === deviceId,
    };
  }, LABEL);
  expect(result).toEqual({
    audio: 1,
    original: 'ended',
    clone: 'live',
    settings: [640, 360],
    picture: [640, 360],
    sameDevice: true,
  });
});

test('respects a site whose camera is blocked', async ({ context, openSite }) => {
  const site = await openSite();
  await listCameras(site);
  await expect(site.locator('#cameras option')).toHaveCount(2);
  const deviceId = await site.locator('#cameras option').last().getAttribute('value');
  const cdp = await context.newCDPSession(site);
  await cdp.send('Browser.setPermission', {
    origin: PAGE_URL,
    permission: { name: 'camera' },
    setting: 'denied',
  });
  const outcome = await site.evaluate(
    (id) =>
      navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: id ?? '' } } }).then(
        () => 'opened',
        (error: DOMException) => error.name,
      ),
    deviceId,
  );
  expect(outcome).toBe('NotAllowedError');
});

test('leaves nothing connected after quick reopening, and stays offline', async ({
  context,
  openSite,
  openStudio,
}) => {
  const external: string[] = [];
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.hostname !== 'localhost') external.push(url.href);
  });
  const studio = await openStudio();
  await studio.locator('#toggle').click();
  const site = await openSite();
  await listCameras(site);
  const distinctIds = await site.evaluate(async (label) => {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const deviceId = devices.find((device) => device.label === label)?.deviceId ?? '';
    const ids = new Set<string>();
    for (let i = 0; i < 10; i++) {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId } });
      ids.add(stream.getTracks()[0]?.id ?? '');
      stream.getTracks()[0]?.stop();
    }
    return ids.size;
  }, LABEL);
  expect(distinctIds).toBe(10);
  await expect(studio.locator('#status')).toContainText('nenhum site usando');
  await openVirtualCamera(site);
  await expect.poll(() => picture(site)).toBe('pattern');
  const engine = await engineTarget(context);
  expect(await engine.requests()).toEqual([]);
  expect(external).toEqual([]);
});

test('stops feeding a page as soon as site access is withdrawn', async ({ openSite, worker }) => {
  const site = await openSite();
  await openVirtualCamera(site);
  await worker.evaluate(() =>
    chrome.runtime.sendMessage({
      target: 'engine',
      type: 'revoke-site',
      match: 'http://localhost/*',
    }),
  );
  await expect(site.locator('#info')).toContainText(', 0 FPS, live');
});

test('refuses a page that bypasses the camera adapter while blocked', async ({
  context,
  openSite,
}) => {
  const site = await openSite();
  const cdp = await context.newCDPSession(site);
  await cdp.send('Browser.setPermission', {
    origin: PAGE_URL,
    permission: { name: 'camera' },
    setting: 'denied',
  });
  const answer = await site.evaluate(
    () =>
      new Promise((resolve) => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = ({ data }) => resolve(data);
        port1.postMessage({ type: 'open', size: {} });
        window.postMessage({ source: 'virtual-camera-studio', kind: 'consume' }, '*', [port2]);
      }),
  );
  expect(answer).toEqual({ type: 'error', code: 'permission-denied' });
});

test('cuts the feed when the camera is blocked during use', async ({ context, openSite }) => {
  const site = await openSite();
  await openVirtualCamera(site);
  await expect(site.locator('#info')).toContainText(/, [1-9]\d* FPS, live/);
  const cdp = await context.newCDPSession(site);
  await cdp.send('Browser.setPermission', {
    origin: PAGE_URL,
    permission: { name: 'camera' },
    setting: 'denied',
  });
  await expect(site.locator('#info')).toContainText(', 0 FPS, live');
});

test('shows the physical webcam, keeps it with the studio closed and remembers it', async ({
  context,
  openSite,
  openStudio,
}) => {
  // Without an origin: Playwright cannot name an extension page here.
  await context.grantPermissions(['camera', 'microphone']);
  const studio = await openStudio();
  await studio.locator('#source').selectOption({ label: 'fake_device_0' });
  await expect.poll(() => picture(studio)).toMatch(/^other/);
  await studio.locator('#toggle').click();
  const site = await openSite();
  await openVirtualCamera(site);
  await expect.poll(() => picture(site)).toMatch(/^other/);
  await expect(site.locator('#info')).toContainText(/1280 × 720, (2[4-9]|3[0-2]) FPS/);

  await studio.reload();
  await expect(studio.locator('#source option:checked')).toHaveText('fake_device_0');
  await studio.locator('#toggle').click();
  await expect.poll(() => picture(site)).toBe('standby');
  await studio.locator('#toggle').click();
  await expect.poll(() => picture(site)).toMatch(/^other/);
  await studio.close();
  await expect(site.locator('#info')).toContainText(/ (2[4-9]|3[0-2]) FPS/);
  await expect.poll(() => picture(site)).toMatch(/^other/);
});
