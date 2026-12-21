import { browser } from 'wxt/browser';
import { type ConsumerEvent, consumerRequestSchema } from '@/src/messaging/consumer-protocol';
import { openEngineChannel } from '@/src/messaging/engine-channel';
import { isPageLink } from '@/src/messaging/page-link';
import type { StudioErrorCode } from '@/src/shared/errors';
import { VIRTUAL_ID_PREFIX } from '@/src/virtual-camera/selection';
import type { DeviceIdentity } from '@/src/virtual-camera/track';

const INSTALL_KEY = 'installId';

/** Stable per site and different between sites, like the browser's own device ids. */
async function identify(): Promise<DeviceIdentity> {
  let { [INSTALL_KEY]: installId } = await browser.storage.local.get(INSTALL_KEY);
  if (typeof installId !== 'string') {
    installId = crypto.randomUUID();
    await browser.storage.local.set({ [INSTALL_KEY]: installId });
  }
  const hash = async (scope: string) => {
    const bytes = new TextEncoder().encode(`${installId}|${location.origin}|${scope}`);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  };
  const device = await hash('device');
  return {
    deviceId: VIRTUAL_ID_PREFIX + device.slice(VIRTUAL_ID_PREFIX.length),
    groupId: await hash('group'),
  };
}

/**
 * Enforced here because the page can tamper with its own script. A computer without a webcam
 * never gets the browser's prompt, so there the activation in the studio is the consent.
 */
async function cameraAllowed(): Promise<boolean> {
  const { state } = await navigator.permissions.query({ name: 'camera' as PermissionName });
  if (state !== 'prompt') return state === 'granted';
  const devices = await navigator.mediaDevices.enumerateDevices();
  return !devices.some((device) => device.kind === 'videoinput');
}

const refuse = (page: MessagePort, code: StudioErrorCode) =>
  page.postMessage({ type: 'error', code } satisfies ConsumerEvent);

async function consume(page: MessagePort): Promise<void> {
  if (await cameraAllowed().catch(() => false)) relay(page);
  else refuse(page, 'permission-denied');
}

function relay(page: MessagePort): void {
  const channel = openEngineChannel();
  channel.onEvent((event: ConsumerEvent) => page.postMessage(event));
  page.onmessage = ({ data }) => {
    const request = consumerRequestSchema.safeParse(data);
    if (!request.success) return refuse(page, 'invalid-request');
    channel.send(request.data);
    if (request.data.type === 'close') {
      channel.close();
      page.close();
    }
  };
}

export default defineUnlistedScript(() => {
  window.addEventListener('message', (event) => {
    const port = event.ports[0];
    if (event.source !== window || !port || !isPageLink(event.data)) return;
    // Registered before any page script, so the page never sees this message.
    event.stopImmediatePropagation();
    if (event.data.kind === 'consume') void consume(port);
    else {
      identify().then(
        (identity) => port.postMessage(identity),
        () => port.postMessage(null),
      );
    }
  });
});
