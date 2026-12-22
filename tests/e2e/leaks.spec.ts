import {
  chooseSource,
  engineTarget,
  expect,
  LABEL,
  listCameras,
  startCamera,
  stopCamera,
  test,
} from './fixtures';

// Tagged so that CI can give it a machine of its own.
test('thirty cycles leave no connection, webcam or growing memory behind @slow', async ({
  context,
  openSite,
  openStudio,
}) => {
  // CI machines draw video without a graphics card.
  test.setTimeout(process.env.CI ? 300_000 : 90_000);
  await context.grantPermissions(['camera', 'microphone']);
  const studio = await openStudio();
  const site = await openSite();
  await listCameras(site);
  const engine = await engineTarget(context);
  const heap: number[] = [];
  await chooseSource(studio, 'webcam');
  // Proves that the count below can see a webcam that is on.
  expect((await engine.usage()).webcams).toBe(1);

  for (let round = 0; round < 3; round++) {
    for (let cycle = 0; cycle < 10; cycle++) {
      await chooseSource(studio, cycle % 2 ? 'pattern' : 'webcam');
      await startCamera(studio);
      await site.evaluate(async (label) => {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const deviceId = devices.find((device) => device.label === label)?.deviceId ?? '';
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { exact: deviceId } },
        });
        await new Promise((resolve) => setTimeout(resolve, 100));
        for (const track of stream.getTracks()) track.stop();
      }, LABEL);
      await stopCamera(studio);
    }
    await studio.waitForTimeout(500);
    const { heapKb, connections, webcams } = await engine.usage();
    // The studio's own preview.
    expect(connections).toBe(1);
    expect(webcams).toBe(0);
    heap.push(heapKb);
  }
  // A single high reading is the engine at work. A leak raises every reading after the first.
  const [first = 0, ...later] = heap;
  const growth = Math.min(...later) - first;
  expect(growth, `heap in KB after 10, 20 and 30 cycles: ${heap}`).toBeLessThan(300);
});
